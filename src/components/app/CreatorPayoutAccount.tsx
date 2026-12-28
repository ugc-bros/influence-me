"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CheckCircle2, Clock3, Landmark } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { payoutStateOf, payoutTexts, type PayoutAccount } from "@/lib/payout-state";
import type { Account } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import home from "./brand/home.module.css";
import hub from "./brand/hub.module.css";

const path = "/api/v1/me/payout-account";
type Mine = { account: PayoutAccount | null };

async function load(): Promise<Loaded<Mine>> {
  // Stripe adds this on the way back from the setup, which does not mean that it is finished.
  const back = new URLSearchParams(window.location.search).has("payout_account");
  const synced = back ? await callApi<PayoutAccount>(`${path}/sync`, undefined, "POST").catch(() => null) : null;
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
    deadline: data?.data?.account?.requirements_deadline,
    code: isFetching ? undefined : data?.code,
    refetch,
  };
}

const refusals: Record<string, Text> = {
  country_not_supported: ["For now we only pay to bank accounts in Mexico.", "Por ahora solo pagamos a cuentas de banco de México."],
};
const unavailable: Text = ["We could not open Stripe. Please try again.", "No pudimos abrir Stripe. Intenta de nuevo."];

/** The payouts of a signed-in creator: today, only the account where they will get them. */
export function CreatorPayoutsLive({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { state, deadline, code, refetch } = usePayoutAccount(account);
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
  const Icon = state === "ready" ? CheckCircle2 : state === "review" ? Clock3 : Landmark;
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
        {texts && (
          <div className={home.task}>
            <span className={home.taskIcon} aria-hidden="true"><Icon size={20} /></span>
            <div className={home.taskText}>
              <strong>{texts.title[lang]}</strong>
              <span>{texts.body[lang]}</span>
              {state === "action" && deadline && (
                <span className={home.warnText}>
                  {es ? "Fecha límite: " : "Deadline: "}
                  {new Date(deadline).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "long" })}
                </span>
              )}
            </div>
            {texts.action && (
              <div className={home.taskActions}>
                <button type="button" className={hub.primaryBtn} disabled={busy} onClick={open}>
                  <span>{busy ? (es ? "Abriendo Stripe..." : "Opening Stripe...") : texts.action[lang]}</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
        {problem && <p role="alert" className="text-sm text-error">{problem[lang]}</p>}
      </section>
      <div className={hub.empty}>
        <strong>{es ? "Todavía no tienes pagos" : "You do not have payouts yet"}</strong>
        <p>{es ? "Aquí verás lo que cobres de tus contratos." : "What you earn from your contracts will show up here."}</p>
      </div>
    </div>
  );
}
