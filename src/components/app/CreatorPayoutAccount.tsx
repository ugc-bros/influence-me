"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, Landmark } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import { pesos } from "@/lib/brand-onboarding";
import { payoutStatuses, type Payout } from "@/lib/creator-home";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { payoutStateOf, payoutTexts, type PayoutAccount, type PayoutState } from "@/lib/payout-state";
import type { Account } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import home from "./brand/home.module.css";
import hub from "./brand/hub.module.css";
import styles from "./payout-account.module.css";

const path = "/api/v1/me/payout-account";
type Mine = { account: PayoutAccount | null };

const chips: Partial<Record<PayoutState, string>> = {
  incomplete: hub.chip_review, action: hub.chip_changes, review: hub.chip_scheduled, ready: hub.chip_approved,
};

/** Whether the creator comes back from the setup in Stripe, which does not mean that they finished it. */
const returned = () => new URLSearchParams(window.location.search).has("payout_account");

async function load(): Promise<Loaded<Mine>> {
  const synced = returned() ? await callApi<PayoutAccount>(`${path}/sync`, undefined, "POST").catch(() => null) : null;
  const { data, code } = synced?.data ? synced : await callApi<PayoutAccount>(path);
  if (code === "payout_account_not_found") return { data: { account: null } };
  return code === undefined ? { data: { account: data as PayoutAccount } } : { code };
}

export function usePayoutAccount(account: Account) {
  const userId = account.kind === "signed-in" ? account.id : null;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["payout-account", userId],
    queryFn: () => load().catch((): Loaded<Mine> => ({ code: "internal" })),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });
  return {
    state: data?.data && payoutStateOf(data.data.account),
    saved: data?.data?.account,
    code: isFetching ? undefined : data?.code,
    refetch,
  };
}

const refusals: Record<string, Text> = {
  country_not_supported: ["For now we only pay to bank accounts in Mexico.", "Por ahora solo pagamos a cuentas de banco de México."],
};
const unavailable: Text = ["We could not open Stripe. Please try again.", "No pudimos abrir Stripe. Intenta de nuevo."];

const payoutChips: Record<Payout["status"], string> = {
  pending: hub.chip_scheduled, succeeded: hub.chip_approved, failed: hub.chip_changes,
};

/** What each payout covers, such as "2 periods and 1 referral bonus". */
function coversOf({ periods, referral_bonuses }: Payout, es: boolean) {
  const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  return [
    ...count(periods.length, es ? "periodo" : "period", es ? "periodos" : "periods"),
    ...count(referral_bonuses.length, es ? "bono por referido" : "referral bonus", es ? "bonos por referido" : "referral bonuses"),
  ].join(es ? " y " : " and ");
}

function PayoutList({ userId }: { userId: string | null }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["payouts", userId],
    queryFn: () => callApi<{ payouts: Payout[] }>("/api/v1/me/payouts").catch(() => ({ data: undefined, code: "internal" })),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });
  const code = isFetching ? undefined : data?.code;
  // The account above already says it.
  if (code === "not_creator") return null;
  if (!data?.data) return <Loading code={code} what={["your payouts", "tus pagos"]} onRetry={() => refetch()} />;
  const dated = data.data.payouts.map((payout) => ({ ...payout, date: payout.occurred_at ?? payout.created_at }));
  const payouts = dated.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  if (!payouts.length) {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Todavía no tienes pagos" : "You do not have payouts yet"}</strong>
        <p>{es ? "Aquí verás lo que cobres de tus contratos." : "What you earn from your contracts will show up here."}</p>
      </div>
    );
  }
  return (
    <section className={hub.card} aria-labelledby="payout-list">
      <div className={hub.cardHead}><h2 id="payout-list">{es ? "Tus pagos" : "Your payouts"}</h2></div>
      <ul className={styles.payouts}>
        {payouts.map((payout) => (
          <li key={payout.id}>
            <div>
              <strong>{payout.currency === "MXN" ? pesos(payout.amount_cents, lang) : `${payout.currency} ${(payout.amount_cents / 100).toFixed(2)}`}</strong>
              <p className={hub.muted}>
                <time dateTime={payout.date}>
                  {new Date(payout.date).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "medium" })}
                </time>
                {coversOf(payout, es) && ` · ${coversOf(payout, es)}`}
              </p>
            </div>
            <span className={`${hub.chip} ${payoutChips[payout.status]}`}>{payoutStatuses[payout.status][lang]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The payouts of a signed-in creator, and the account where they get them. */
export function CreatorPayoutsLive({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { state, saved, code, refetch } = usePayoutAccount(account);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Text>();

  async function open() {
    setBusy(true);
    setProblem(undefined);
    const { data, code } = await callApi<{ url: string }>(path, undefined, "POST")
      .catch(() => ({ data: undefined, code: "internal" }));
    // Stays busy while the browser leaves for Stripe.
    if (data) return window.location.assign(data.url);
    setBusy(false);
    setProblem(refusals[code ?? ""] ?? unavailable);
  }

  const texts = state && payoutTexts[state];
  const dateOf = (date: string, format: Intl.DateTimeFormatOptions) => new Date(date).toLocaleString(es ? "es-MX" : "en-US", format);
  return (
    <div className={hub.page}>
      <PageHeader title={es ? "Pagos" : "Payouts"} />
      <section className={hub.card} aria-label={es ? "Tu cuenta de pago" : "Your payout account"}>
        {!texts && code === "not_creator" && (
          <>
            <p className={hub.muted}>{es ? "Esta cuenta todavía no tiene un perfil de creador." : "This account does not have a creator profile yet."}</p>
            <Link href="/onboarding?role=creator" className={hub.textLink}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
          </>
        )}
        {!texts && code !== "not_creator" && <Loading code={code} what={["your payout account", "tu cuenta de pago"]} onRetry={() => refetch()} />}
        {state && texts && (
          <div className={`${styles.account} ${styles[state] ?? ""} ${returned() ? styles.arrived : ""}`}>
            <span className={styles.icon} aria-hidden="true">
              <Landmark size={22} strokeWidth={1.8} />
              {state === "ready" && <span className={styles.check}><Check size={12} strokeWidth={3.2} /></span>}
            </span>
            <div className={styles.text}>
              <div className={styles.title}>
                <h2>{texts.title[lang]}</h2>
                {texts.label && <span className={`${hub.chip} ${chips[state]}`}>{texts.label[lang]}</span>}
              </div>
              <p>{texts.body[lang]}</p>
              {state === "action" && saved?.requirements_deadline && (
                <p className={home.warnText}>
                  {es ? "Fecha límite: " : "Deadline: "}{dateOf(saved.requirements_deadline, { dateStyle: "long" })}
                </p>
              )}
              {saved && (state === "ready" || state === "review") && (
                <p className={styles.checked}>
                  {es ? "Consultado en Stripe: " : "Checked with Stripe: "}
                  <time dateTime={saved.synced_at}>{dateOf(saved.synced_at, { dateStyle: "medium", timeStyle: "short" })}</time>
                </p>
              )}
            </div>
            {texts.action && (
              <button type="button" className={hub.primaryBtn} disabled={busy} onClick={open}>
                <span>{busy ? (es ? "Abriendo Stripe..." : "Opening Stripe...") : texts.action[lang]}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        {problem && <p role="alert" className="text-sm text-error">{problem[lang]}</p>}
      </section>
      <PayoutList userId={account.kind === "signed-in" ? account.id : null} />
    </div>
  );
}
