-- Contratar, pausar y cobrar la Suscripción de una Marca con Stripe Billing.

ALTER TABLE subscriptions
    ADD COLUMN cancel_at_period_end boolean NOT NULL DEFAULT false,
    ADD COLUMN payment_failed_at    timestamptz,
    ADD COLUMN synced_at            timestamptz NOT NULL DEFAULT now();

COMMENT ON COLUMN subscriptions.cancel_at_period_end IS
    'La Marca pidió no renovar: sigue vigente hasta paid_through y después queda ended.';
COMMENT ON COLUMN subscriptions.payment_failed_at IS
    'Cuándo falló el cobro que sigue sin pagarse. A las 24 horas, mark_overdue_subscriptions la deja past_due. Nulo si está al corriente.';
COMMENT ON COLUMN subscriptions.synced_at IS
    'Cuándo se leyó de Stripe esta copia. Una lectura más vieja nunca la sustituye.';

CREATE INDEX subscriptions_payment_failed_at_idx ON subscriptions (payment_failed_at)
    WHERE payment_failed_at IS NOT NULL;

-- Un intento de contratar o reanudar que todavía no termina. Su id es la llave
-- de idempotencia en Stripe: dos llamadas a la vez, o una repetida tras una
-- falla, usan el mismo intento y cobran una sola vez.
CREATE TABLE subscription_attempts (
    brand_id        uuid PRIMARY KEY REFERENCES brands (id),
    id              uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    subscription_id uuid NOT NULL,
    plan_version_id uuid NOT NULL REFERENCES plan_versions (id),
    term_months     int NOT NULL CHECK (term_months IN (1, 6, 12)),
    currency        text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    amount_cents    bigint NOT NULL,
    trial_ends_at   timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE subscription_attempts IS
    'Interna. Intento abierto de contratar o reanudar una Suscripción, uno por Marca. Se borra cuando Stripe la crea o la rechaza.';
COMMENT ON COLUMN subscription_attempts.subscription_id IS
    'El id que tendrá la Suscripción nueva, o el de la que se reanuda. Sin llave foránea: la nueva todavía no existe.';
COMMENT ON COLUMN subscription_attempts.trial_ends_at IS
    'Fin de la prueba gratis. Nulo si se cobra en el momento.';

-- Interna: sin permisos ni políticas, solo la usa el servidor.
ALTER TABLE subscription_attempts ENABLE ROW LEVEL SECURITY;

-- Abre un intento o devuelve el que ya está abierto. Sin chosen_plan_id, el
-- intento es de reanudar la Suscripción pausada, con el precio vigente de su
-- Plan. Solo la ejecuta el servidor (service_role), que ya comprobó quién
-- llama. outcome: open, in_progress (hay otro intento, distinto),
-- brand_not_active, exists, not_found, not_paused o no_price. attempt solo viene
-- con open e in_progress.
CREATE FUNCTION public.open_subscription_attempt(
    subscribing_id uuid, chosen_plan_id uuid, chosen_months int, skip_trial boolean)
RETURNS TABLE (outcome text, attempt jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    brand public.brands;
    current_one public.subscriptions;
    wanted_plan uuid := chosen_plan_id;
    wanted_months int := chosen_months;
    version_id uuid;
    price bigint;
    trial boolean := false;
    opened public.subscription_attempts;
    found_outcome text := 'open';
BEGIN
    -- Aparta la Marca: dos llamadas a la vez no abren dos intentos.
    SELECT b.* INTO STRICT brand FROM public.brands b WHERE b.id = subscribing_id FOR UPDATE;
    IF brand.status IN ('suspended', 'closed') THEN
        RETURN QUERY SELECT 'brand_not_active', NULL::jsonb;
        RETURN;
    END IF;
    SELECT s.* INTO current_one FROM public.subscriptions s WHERE s.brand_id = brand.id AND s.status <> 'ended';
    IF chosen_plan_id IS NULL THEN
        IF current_one.id IS NULL OR current_one.status <> 'paused' THEN
            RETURN QUERY SELECT CASE WHEN current_one.id IS NULL THEN 'not_found' ELSE 'not_paused' END, NULL::jsonb;
            RETURN;
        END IF;
        wanted_months := current_one.term_months;
        SELECT v.plan_id INTO STRICT wanted_plan FROM public.plan_versions v WHERE v.id = current_one.plan_version_id;
    ELSIF current_one.id IS NOT NULL THEN
        RETURN QUERY SELECT 'exists', NULL::jsonb;
        RETURN;
    ELSE
        -- La prueba es una sola por Marca, en su primera Suscripción.
        trial := NOT skip_trial AND NOT EXISTS (SELECT FROM public.subscriptions s WHERE s.brand_id = brand.id);
    END IF;

    SELECT (p.version->>'id')::uuid, (offered->>'amount_cents')::bigint INTO version_id, price
      FROM public.current_plans() p CROSS JOIN LATERAL jsonb_array_elements(p.prices) offered
     WHERE p.id = wanted_plan AND offered->>'currency' = brand.charge_currency
       AND (offered->>'term_months')::int = wanted_months;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'no_price', NULL::jsonb;
        RETURN;
    END IF;

    SELECT a.* INTO opened FROM public.subscription_attempts a WHERE a.brand_id = brand.id;
    IF NOT FOUND THEN
        INSERT INTO public.subscription_attempts
               (brand_id, subscription_id, plan_version_id, term_months, currency, amount_cents, trial_ends_at)
        VALUES (brand.id, coalesce(current_one.id, gen_random_uuid()), version_id, wanted_months, brand.charge_currency,
                price, CASE WHEN trial THEN now() + interval '1 month' END)
        RETURNING * INTO opened;
    ELSIF opened.plan_version_id <> version_id OR opened.term_months <> wanted_months
          OR (opened.trial_ends_at IS NOT NULL) <> trial THEN
        found_outcome := 'in_progress';
    END IF;
    RETURN QUERY SELECT found_outcome, to_jsonb(opened) || jsonb_build_object(
        'stale', opened.created_at < now() - interval '1 minute', 'plan_key', p.key, 'plan_name', p.name)
      FROM public.plan_versions v JOIN public.plans p ON p.id = v.plan_id WHERE v.id = opened.plan_version_id;
END
$$;

-- Copia una suscripción de Stripe, leída en read_at. La primera vez cierra el
-- intento que la creó. paid_from y paid_to son el plazo de su última factura, y
-- vienen nulos si no está pagada: un cobro pendiente nunca mueve paid_through.
-- Solo la ejecuta el servidor (service_role). outcome: saved, paused (aquí está
-- en pausa, así que en Stripe no debe seguir) o unknown.
CREATE FUNCTION public.save_subscription(
    stripe_id text, seen_attempt_id uuid, read_at timestamptz, stripe_status text, ending boolean,
    paid_from timestamptz, paid_to timestamptz)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    done public.subscription_attempts;
BEGIN
    -- Aparta la Marca, igual que open_subscription_attempt.
    PERFORM FROM public.brands b JOIN public.subscription_attempts a ON a.brand_id = b.id
      WHERE a.id = seen_attempt_id FOR UPDATE OF b;
    DELETE FROM public.subscription_attempts a WHERE a.id = seen_attempt_id RETURNING * INTO done;
    IF FOUND THEN
        INSERT INTO public.subscriptions AS s
               (id, brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through,
                stripe_subscription_id, synced_at)
        VALUES (done.subscription_id, done.brand_id, done.plan_version_id, done.term_months, done.currency, 'active',
                public.business_date(coalesce(paid_from, now())), public.business_date(coalesce(paid_to, now())),
                stripe_id, '-infinity')
        ON CONFLICT (id) DO UPDATE
           SET plan_version_id = excluded.plan_version_id, status = 'active',
               current_term_starts_on = excluded.current_term_starts_on, paid_through = excluded.paid_through,
               stripe_subscription_id = excluded.stripe_subscription_id, cancel_at_period_end = false,
               payment_failed_at = NULL, synced_at = '-infinity';
    END IF;

    UPDATE public.subscriptions s
       SET status = CASE WHEN stripe_status IN ('canceled', 'incomplete_expired') THEN 'ended'
                         WHEN stripe_status IN ('trialing', 'active') THEN stripe_status
                         ELSE s.status END,
           payment_failed_at = CASE WHEN stripe_status IN ('canceled', 'incomplete_expired', 'trialing', 'active') THEN NULL
                                    ELSE coalesce(s.payment_failed_at, now()) END,
           -- Nunca retroceden: paid_through también se recorre a mano por un mes sin cobro.
           current_term_starts_on = greatest(s.current_term_starts_on, public.business_date(paid_from)),
           paid_through = greatest(s.paid_through, public.business_date(paid_to)),
           cancel_at_period_end = ending, synced_at = read_at, updated_at = now()
     WHERE s.stripe_subscription_id = stripe_id AND s.status NOT IN ('paused', 'ended') AND s.synced_at <= read_at;
    RETURN QUERY SELECT coalesce(
        (SELECT CASE s.status WHEN 'paused' THEN 'paused' ELSE 'saved' END
           FROM public.subscriptions s WHERE s.stripe_subscription_id = stripe_id), 'unknown');
END
$$;

-- Guarda una factura pagada: el Cobro de suscripción con su Obligación y, si
-- Stripe cobró una tarjeta, su Movimiento y sus Asignaciones. Una factura ya
-- guardada no cambia nada. Solo la ejecuta el servidor (service_role).
CREATE FUNCTION public.record_subscription_charge(
    charged_id uuid, invoice_id text, total bigint, paid_currency text, covers_start timestamptz, covers_end timestamptz,
    movement jsonb)
RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    -- En MXN el precio ya incluye el 16 % de IVA. En USD se cobra sin IVA.
    tax bigint := CASE paid_currency WHEN 'MXN' THEN total - round(total / 1.16) ELSE 0 END;
    charge_id uuid;
    moved_id uuid;
BEGIN
    -- Aparta la Suscripción: dos avisos a la vez no guardan dos veces la factura.
    PERFORM FROM public.subscriptions s WHERE s.id = charged_id FOR UPDATE;
    IF EXISTS (SELECT FROM public.subscription_charges c WHERE c.stripe_invoice_id = invoice_id) THEN
        RETURN;
    END IF;
    INSERT INTO public.obligations (obligation_kind) VALUES ('subscription_charge') RETURNING id INTO charge_id;
    INSERT INTO public.subscription_charges
           (id, subscription_id, amount_cents, tax_cents, currency, covers_from, covers_to, stripe_invoice_id)
    VALUES (charge_id, charged_id, total, tax, paid_currency,
            public.business_date(covers_start), public.business_date(covers_end), invoice_id);
    IF movement IS NULL THEN
        RETURN;
    END IF;
    INSERT INTO public.money_movements
           (kind, amount_cents, currency, settlement_amount_cents, exchange_rate, stripe_fee_cents, status, stripe_object_id,
            stripe_payment_intent_id, stripe_balance_transaction_id, idempotency_key, occurred_at)
    VALUES ('charge', total, paid_currency, (movement->>'settlement_amount_cents')::bigint,
            (movement->>'exchange_rate')::numeric, (movement->>'stripe_fee_cents')::bigint, 'succeeded',
            movement->>'stripe_object_id', movement->>'stripe_payment_intent_id',
            movement->>'stripe_balance_transaction_id', invoice_id, (movement->>'occurred_at')::timestamptz)
    RETURNING id INTO moved_id;
    INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
    SELECT moved_id, charge_id, part.cents, part.category, 'regular'
      FROM (VALUES (total - tax, 'platform_revenue'), (tax, 'tax')) AS part (cents, category)
     WHERE part.cents > 0;
END
$$;

-- Pausa la Suscripción de una Marca. Los días ya pagados se pierden. Repetirla
-- sobre una pausada vuelve a responder saved, para terminar una pausa que falló
-- en Stripe. Solo la ejecuta el servidor (service_role). outcome: saved,
-- not_found, not_active, not_monthly o active_contracts.
CREATE FUNCTION public.pause_subscription(paused_brand_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    current_one public.subscriptions;
BEGIN
    -- Aparta la Marca, igual que sign_contract: nadie firma mientras se pausa.
    PERFORM FROM public.brands b WHERE b.id = paused_brand_id FOR UPDATE;
    SELECT s.* INTO current_one FROM public.subscriptions s
     WHERE s.brand_id = paused_brand_id AND s.status <> 'ended' FOR UPDATE;
    outcome := CASE
        WHEN current_one.id IS NULL THEN 'not_found'
        WHEN current_one.status = 'paused' THEN 'saved'
        WHEN current_one.status <> 'active' OR current_one.payment_failed_at IS NOT NULL THEN 'not_active'
        WHEN current_one.term_months <> 1 THEN 'not_monthly'
        WHEN EXISTS (SELECT FROM public.contracts c
                      WHERE c.brand_id = paused_brand_id AND c.status IN ('active', 'paused')) THEN 'active_contracts'
        ELSE 'pausing' END;
    IF outcome = 'pausing' THEN
        UPDATE public.subscriptions s SET status = 'paused', updated_at = now() WHERE s.id = current_one.id;
        outcome := 'saved';
    END IF;
    RETURN NEXT;
END
$$;

-- Deja past_due las Suscripciones con un cobro fallido desde hace 24 horas. No
-- hay tareas programadas: el servidor la llama antes de leer o usar el estado.
-- Solo la ejecuta el servidor (service_role).
CREATE FUNCTION public.mark_overdue_subscriptions()
RETURNS void
LANGUAGE sql SET search_path = '' AS $$
    UPDATE public.subscriptions s SET status = 'past_due', updated_at = now()
     WHERE s.payment_failed_at <= now() - interval '24 hours' AND s.status IN ('trialing', 'active')
$$;

REVOKE EXECUTE ON FUNCTION public.open_subscription_attempt(uuid, uuid, int, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.save_subscription(text, uuid, timestamptz, text, boolean, timestamptz, timestamptz)
    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_subscription_charge(uuid, text, bigint, text, timestamptz, timestamptz, jsonb)
    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pause_subscription(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_overdue_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_subscription_attempt(uuid, uuid, int, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_subscription(text, uuid, timestamptz, text, boolean, timestamptz, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_subscription_charge(uuid, text, bigint, text, timestamptz, timestamptz, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.pause_subscription(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_overdue_subscriptions() TO service_role;
