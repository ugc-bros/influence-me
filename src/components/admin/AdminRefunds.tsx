"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loading } from "@/app/onboarding/CreatorParts";
import { PageHeader } from "@/components/app/brand/bits";
import hub from "@/components/app/brand/hub.module.css";
import { SegmentedControl } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";

type Movement = { id: string; amount_cents: number; stripe_object_id: string; occurred_at: string | null };
type Refund = Movement & {
  currency: string;
  status: "pending" | "succeeded" | "failed";
  created_at: string;
  charge: Movement | null;
};

const states: Record<Refund["status"], { text: Text; chip: string }> = {
  pending: { text: ["In progress", "En proceso"], chip: hub.chip_review },
  succeeded: { text: ["Refunded", "Reembolsado"], chip: hub.chip_approved },
  failed: { text: ["Failed", "Falló"], chip: hub.chip_changes },
};

/** The API decides who is an Admin. This only shows its answer. */
export function AdminRefunds() {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const account = useAccount();
  const userId = account.kind === "signed-in" ? account.id : null;
  const [filter, setFilter] = useState<"failed" | "all">("failed");
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["admin-refunds", userId, filter],
    queryFn: () => callApi<{ refunds: Refund[] }>(`/api/v1/admin/refunds${filter === "failed" ? "?status=failed" : ""}`)
      .catch(() => ({ data: undefined, code: "internal" })),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });

  const code = isFetching ? undefined : data?.code;
  if (account.kind === "signed-out" || code === "unauthenticated") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Inicia sesión para continuar" : "Sign in to continue"}</strong>
        <Link href="/login?next=/admin/refunds" className={hub.primaryBtn}>{es ? "Iniciar sesión" : "Sign in"}</Link>
      </div>
    );
  }
  if (account.kind === "demo" || code === "not_admin") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "No tienes acceso a esta página" : "You do not have access to this page"}</strong>
      </div>
    );
  }

  const money = (cents: number, currency: string) => new Intl.NumberFormat(es ? "es-MX" : "en-US",
    { style: "currency", currency, currencyDisplay: "code" }).format(cents / 100);
  const day = (date: string) => new Date(date).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "medium" });
  // Someone who is not an Admin never sees more than that it loads.
  if (!data?.data) {
    return <Loading code={account.kind === "error" ? "internal" : code} what={["the refunds", "los reembolsos"]}
      onRetry={() => (account.kind === "error" ? window.location.reload() : void refetch())} />;
  }
  const { refunds } = data.data;
  return (
    <div className={hub.page}>
      <PageHeader title={es ? "Reembolsos" : "Refunds"}
        meta={[es ? "Solo lectura: aquí no se envía ni se reintenta ninguno" : "Read-only: nothing is sent or retried here"]}
        actions={<Link href="/app" className={hub.ghostBtn}>{es ? "Volver a la app" : "Back to the app"}</Link>} />
      <SegmentedControl label={es ? "Qué reembolsos ver" : "Which refunds to see"} value={filter} onChange={setFilter}
        options={[{ value: "failed", label: es ? "Fallidos" : "Failed" }, { value: "all", label: es ? "Todos" : "All" }]} />
      {refunds.length === 0 ? (
        <div className={hub.empty}>
          <strong>{filter === "failed"
            ? es ? "Ningún reembolso ha fallado" : "No refund has failed"
            : es ? "Todavía no hay reembolsos" : "There are no refunds yet"}</strong>
        </div>
      ) : (
        <ul className="grid gap-3">
          {refunds.map((refund) => (
            <li key={refund.id} className={hub.card}>
              <div className={hub.cardHead}>
                <h2>{money(refund.amount_cents, refund.currency)}</h2>
                <span className={`${hub.chip} ${states[refund.status].chip}`}>{states[refund.status].text[lang]}</span>
              </div>
              {refund.status === "failed" && (
                <p className="text-sm">
                  {es ? "La Marca no recibió este dinero. Revisa el motivo en Stripe." : "The Brand did not get this money. Check the reason in Stripe."}
                </p>
              )}
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Detail name={es ? "Reembolso" : "Refund"} text={day(refund.occurred_at ?? refund.created_at)}
                  stripeId={refund.stripe_object_id} />
                {refund.charge && (
                  <Detail name={es ? "Cobro original" : "Original charge"} stripeId={refund.charge.stripe_object_id}
                    text={[money(refund.charge.amount_cents, refund.currency),
                      refund.charge.occurred_at && day(refund.charge.occurred_at)].filter(Boolean).join(" · ")} />
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Detail = ({ name, text, stripeId }: { name: string; text: string; stripeId: string }) => (
  <div>
    <dt className={hub.overline}>{name}</dt>
    <dd>{text}</dd>
    <dd className={`${hub.muted} text-xs break-all select-all`}>{stripeId}</dd>
  </div>
);
