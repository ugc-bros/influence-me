"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Copy, FileText, Landmark, Megaphone, Send, Sparkles } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import { kinds, pesos } from "@/lib/brand-onboarding";
import type { Campaign } from "@/lib/campaign-form";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { payoutTexts } from "@/lib/payout-state";
import type { Account } from "@/lib/use-account";
import hub from "./brand/hub.module.css";
import styles from "./CreatorDashboard.module.css";
import { usePayoutAccount } from "./CreatorPayoutAccount";

type Data = {
  creator: { display_name: string; username: string; referral_code: string };
  candidacies: { id: string; campaign_id: string; status: string; campaign: Campaign }[];
  campaigns: Campaign[];
  contracts: { status: string }[];
};

const campaignsPath = "/app/creator/opportunities";
const failed = () => ({ data: undefined, code: "internal" });

async function load(): Promise<Loaded<Data>> {
  const [creator, mine, open, signed] = await Promise.all([
    callApi<Data["creator"]>("/api/v1/me/creator").catch(failed),
    callApi<Pick<Data, "candidacies">>("/api/v1/me/candidacies").catch(failed),
    callApi<Pick<Data, "campaigns">>("/api/v1/campaigns").catch(failed),
    callApi<Pick<Data, "contracts">>("/api/v1/me/contracts").catch(failed),
  ]);
  if (!creator.data) return { code: creator.code };
  if (!mine.data) return { code: mine.code };
  if (!open.data) return { code: open.code };
  if (!signed.data) return { code: signed.code };
  return { data: { creator: creator.data, ...mine.data, ...open.data, ...signed.data } };
}

/** The home of a signed-in creator: the layout of the demo, only with what the API already answers. */
export function CreatorHomeLive({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const userId = account.kind === "signed-in" ? account.id : null;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["creator-home", userId],
    queryFn: () => load().catch(failed),
    enabled: userId !== null,
    staleTime: 0,
    gcTime: 0,
  });
  const payout = usePayoutAccount(account);
  const [copied, setCopied] = useState(false);

  const code = isFetching ? undefined : data?.code;
  if (code === "not_creator") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Esta cuenta todavía no tiene un perfil de creador" : "This account does not have a creator profile yet"}</strong>
        <Link href="/onboarding?role=creator" className={hub.primaryBtn}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
      </div>
    );
  }
  // Waits for both, so that nothing moves once it is on the screen.
  if (!data?.data || (!payout.state && !payout.code)) {
    return <Loading code={code} what={["your home", "tu inicio"]} onRetry={() => refetch()} />;
  }

  const { creator, candidacies, campaigns, contracts } = data.data;
  const count = (rows: { status: string }[], status: string) => rows.filter((row) => row.status === status).length;
  const invitations = candidacies.filter(({ status }) => status === "invited");
  const pending = count(candidacies, "pending");
  const active = count(contracts, "active");
  const toSign = count(contracts, "pending_signature");
  const answered = new Set(candidacies.map(({ campaign_id }) => campaign_id));
  const fresh = campaigns.filter(({ id }) => !answered.has(id)).slice(0, 4);
  const payoutTask: { title: Text; body: Text } | false = payout.state
    ? payoutTexts[payout.state].action !== undefined && payoutTexts[payout.state]
    : { title: ["We could not check your payout account", "No pudimos revisar tu cuenta de pago"], body: ["Open Payouts to try again.", "Abre Pagos para intentar de nuevo."] };

  const kpis: { label: Text; value: number; sub: Text; card: string; icon: string; Icon: typeof Send }[] = [
    {
      label: ["Invitations", "Invitaciones"], value: invitations.length, Icon: Sparkles,
      sub: invitations.length ? ["Waiting for your answer", "Esperan tu respuesta"] : ["None waiting", "Ninguna pendiente"],
      card: styles.kpiCardBlue, icon: styles.kpiIconBlue,
    },
    {
      label: ["Applications", "Postulaciones"], value: pending, Icon: Send,
      sub: pending ? ["Under review by the brand", "En revisión por la marca"] : ["None under review", "Ninguna en revisión"],
      card: styles.kpiCardIndigo, icon: styles.kpiIconIndigo,
    },
    {
      label: ["Active contracts", "Contratos activos"], value: active, Icon: FileText,
      sub: toSign ? [`${toSign} waiting for signatures`, `${toSign} por firmar`] : ["None waiting for signatures", "Ninguno por firmar"],
      card: styles.kpiCardGreen, icon: styles.kpiIconGreen,
    },
  ];

  async function copyReferral() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/brand-profile?ref=${encodeURIComponent(creator.referral_code)}`);
    } catch {
      return; // The code is on the screen and can be typed.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? `Hola, ${creator.display_name}` : `Welcome back, ${creator.display_name}`}</h1>
          <p className={styles.headerSub}><span className={styles.headerHandle}>@{creator.username}</span></p>
        </div>
        <div className={styles.headerActions}>
          <Link href={campaignsPath} className={styles.primaryBtn}>
            <Megaphone size={16} aria-hidden="true" />
            <span>{es ? "Ver campañas" : "See campaigns"}</span>
          </Link>
        </div>
      </header>

      <section className={styles.kpiCards} aria-label={es ? "Tu actividad" : "Your activity"}>
        {kpis.map(({ label, value, sub, card, icon, Icon }) => (
          <div key={label[0]} className={`${styles.kpiCard} ${card}`}>
            <span className={`${styles.kpiIcon} ${icon}`} aria-hidden="true"><Icon size={19} /></span>
            <div className={styles.kpiBody}>
              <span className={styles.metricLabel}>{label[lang]}</span>
              <div className={styles.metricValRow}><strong>{value}</strong></div>
              <span className={styles.metricSub}>{sub[lang]}</span>
            </div>
          </div>
        ))}
      </section>

      <div className={styles.grid}>
        <section className={styles.queueColumn} aria-labelledby="home-campaigns">
          <div className={styles.sectionHead}>
            <h2 id="home-campaigns">{es ? "Campañas para ti" : "Campaigns for you"}</h2>
            <Link href={campaignsPath} className={styles.textLink}>{es ? "Ver todas" : "See all"}</Link>
          </div>
          {fresh.length === 0 && (
            <div className={hub.empty}>
              <strong>{es ? "No hay campañas nuevas para tu nivel" : "No new campaigns for your level"}</strong>
              <p>{es ? "Cuando una marca publique una, aparecerá aquí." : "When a brand publishes one, it will show up here."}</p>
            </div>
          )}
          <div className={styles.dayList}>
            {fresh.map(({ id, title, kind, slots, offered_amount_cents }) => (
              <Link key={id} href={campaignsPath} className={`${styles.postCard} ${styles.campaignCard}`}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true"><Megaphone size={18} /></span>
                <div className={styles.postBody}>
                  <p className={styles.postCaption}>{title}</p>
                  <div className={styles.postMeta}>
                    <span className={styles.postTime}>{pesos(offered_amount_cents, lang)}</span>
                    <span className={styles.metaDot} aria-hidden="true">·</span>
                    <span className={styles.postBrand}>{kinds[kind].name[lang]}</span>
                    <span className={styles.metaDot} aria-hidden="true">·</span>
                    <span className={styles.postBrand}>
                      {es ? `${slots} ${slots === 1 ? "lugar" : "lugares"}` : `${slots} ${slots === 1 ? "spot" : "spots"}`}
                    </span>
                  </div>
                </div>
                <div className={styles.postRight}><ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" /></div>
              </Link>
            ))}
          </div>
        </section>

        <aside className={`${styles.railColumn} ${styles.railSplit}`}>
          <section className={styles.railCard} aria-labelledby="home-today">
            <div className={styles.railCardHead}><h2 id="home-today">{es ? "Pendientes" : "Needs attention"}</h2></div>
            {!payoutTask && invitations.length === 0 && (
              <p className={styles.railNote}>{es ? "Todo al día. No tienes nada pendiente." : "All caught up. Nothing is waiting for you."}</p>
            )}
            <div className={`${styles.actionList} ${styles.actionWrap}`}>
              {payoutTask && (
                <Link href="/app/creator/earnings" className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconGreen}`} aria-hidden="true"><Landmark size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{payoutTask.title[lang]}</strong>
                    <span>{payoutTask.body[lang]}</span>
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              )}
              {invitations.map(({ id, campaign }) => (
                <Link key={id} href={campaignsPath} className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconViolet}`} aria-hidden="true"><Sparkles size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{campaign.title}</strong>
                    <span>{es ? "Una marca te invitó. Responde." : "A brand invited you. Answer it."}</span>
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>

          <section className={styles.railCard} aria-labelledby="home-referral">
            <div className={styles.railCardHead}><h2 id="home-referral">{es ? "Invita a una marca" : "Invite a brand"}</h2></div>
            <p className={styles.railNote}>
              {es ? "Tu enlace abre el registro de la marca con tu código puesto." : "Your link opens the brand sign-up with your code filled in."}
            </p>
            <div className={styles.shareRow}>
              <span className={styles.shareText}>{creator.referral_code}</span>
              <button type="button" className={styles.iconCopyBtn} onClick={copyReferral}
                aria-label={es ? "Copiar tu enlace" : "Copy your link"}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              </button>
            </div>
            <span role="status" className="sr-only">{copied && (es ? "Enlace copiado" : "Link copied")}</span>
          </section>
        </aside>
      </div>
    </div>
  );
}
