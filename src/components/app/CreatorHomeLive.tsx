"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Landmark, Megaphone, Sparkles } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import { useLocale } from "@/lib/i18n";
import { payoutTexts } from "@/lib/payout-state";
import type { Account } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import home from "./brand/home.module.css";
import hub from "./brand/hub.module.css";
import { usePayoutAccount } from "./CreatorPayoutAccount";
import { useCreator } from "./CreatorProfileCard";

type Candidacies = { candidacies: { id: string; status: string; campaign: { title: string } }[] };

/** The home of a signed-in creator: what waits for them, read from the API. */
export function CreatorHomeLive({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { creator, code, onRetry } = useCreator(account);
  const payout = usePayoutAccount(account);
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["my-candidacies", account.kind === "signed-in" ? account.id : null],
    queryFn: () => callApi<Candidacies>("/api/v1/me/candidacies").catch((): Loaded<Candidacies> => ({ code: "internal" })),
    enabled: creator !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
  const invitations = data?.data?.candidacies.filter(({ status }) => status === "invited");
  const pendingPayout = payout.state && payoutTexts[payout.state].action ? payoutTexts[payout.state] : undefined;

  return (
    <div className={hub.page}>
      <PageHeader
        title={creator ? (es ? `Hola, ${creator.display_name}` : `Hi, ${creator.display_name}`) : es ? "Inicio" : "Home"}
        meta={creator && [`@${creator.username}`]}
        actions={creator && (
          <Link href="/app/creator/opportunities" className={hub.primaryBtn}>
            <Megaphone size={16} className={hub.limeAccent} aria-hidden="true" />
            <span>{es ? "Ver campañas" : "See campaigns"}</span>
          </Link>
        )}
      />

      {!creator && code === "not_creator" && (
        <div className={hub.empty}>
          <strong>{es ? "Esta cuenta todavía no tiene un perfil de creador" : "This account does not have a creator profile yet"}</strong>
          <Link href="/onboarding?role=creator" className={hub.primaryBtn}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
        </div>
      )}
      {!creator && code !== "not_creator" && <Loading code={code} what={["your profile", "tu perfil"]} onRetry={onRetry} />}

      {creator && (
        <section className={hub.card} aria-labelledby="home-today">
          <div className={hub.cardHead}>
            <h2 id="home-today">{es ? "Pendientes" : "Needs attention"}</h2>
          </div>
          {!payout.state && (
            <Loading code={payout.code} what={["your payout account", "tu cuenta de pago"]} onRetry={() => payout.refetch()} />
          )}
          {!invitations && (
            <Loading code={isFetching ? undefined : data?.code} what={["your invitations", "tus invitaciones"]} onRetry={() => refetch()} />
          )}
          {payout.state && invitations && !pendingPayout && invitations.length === 0 && (
            <div className={hub.empty}>
              <strong>{es ? "Todo al día" : "All caught up"}</strong>
              <p>{es ? "No tienes nada pendiente." : "Nothing is waiting for you."}</p>
            </div>
          )}
          <ul className={home.tasks}>
            {pendingPayout && (
              <li className={home.task}>
                <span className={home.taskIcon} aria-hidden="true"><Landmark size={20} /></span>
                <div className={home.taskText}>
                  <strong>{pendingPayout.title[lang]}</strong>
                  <span>{pendingPayout.body[lang]}</span>
                </div>
                <div className={home.taskActions}>
                  <Link href="/app/creator/earnings" className={hub.quietBtn}>
                    <span>{es ? "Ir a Pagos" : "Go to Payouts"}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </li>
            )}
            {invitations?.map(({ id, campaign }) => (
              <li key={id} className={home.task}>
                <span className={home.taskIcon} aria-hidden="true"><Sparkles size={20} /></span>
                <div className={home.taskText}>
                  <strong>{campaign.title}</strong>
                  <span>{es ? "Una marca te invitó a esta campaña." : "A brand invited you to this campaign."}</span>
                </div>
                <div className={home.taskActions}>
                  <Link href="/app/creator/opportunities" className={hub.quietBtn}>
                    <span>{es ? "Responder" : "Answer"}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
