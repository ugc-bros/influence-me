"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Clapperboard, Clock3, Copy, FileText, Landmark, Megaphone, Send, Sparkles, Store, UploadCloud, Wallet } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { callApi } from "@/lib/api-client";
import { kinds, pesos } from "@/lib/brand-onboarding";
import type { Campaign } from "@/lib/campaign-form";
import {
  bonusText, changesRequested, earnings, lateWithoutChanges, upcoming,
  type Brand, type HomeContract, type Payout, type Period, type ReferredBrand, type Work,
} from "@/lib/creator-home";
import { waitsFor } from "@/lib/contract-view";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { payoutTexts } from "@/lib/payout-state";
import type { Account } from "@/lib/use-account";
import hub from "./brand/hub.module.css";
import styles from "./CreatorDashboard.module.css";
import { usePayoutAccount } from "./CreatorPayoutAccount";
import { CreatorPublicPageCard } from "./CreatorPublicPageCard";

type Mine = {
  creator: { display_name: string; username: string; status: string };
  candidacies: { id: string; campaign_id: string; status: string; campaign: Campaign }[];
  campaigns: Campaign[];
  contracts: HomeContract[];
  payouts: Payout[];
  referrals: { referral_code: string; brands: ReferredBrand[] };
};
type Data = Mine & { works: Work[]; readAt: number };

const campaignsPath = "/app/creator/opportunities";
/** How many deliveries fit: a Canvas contract has one a day. */
const shown = 4;
const failed = () => ({ data: undefined, code: "internal" });

async function load(): Promise<Loaded<Data>> {
  const [creator, mine, open, signed, paid, referrals] = await Promise.all([
    callApi<Mine["creator"]>("/api/v1/me/creator").catch(failed),
    callApi<Pick<Mine, "candidacies">>("/api/v1/me/candidacies").catch(failed),
    callApi<Pick<Mine, "campaigns">>("/api/v1/campaigns").catch(failed),
    callApi<Pick<Mine, "contracts">>("/api/v1/me/contracts").catch(failed),
    callApi<Pick<Mine, "payouts">>("/api/v1/me/payouts").catch(failed),
    callApi<Mine["referrals"]>("/api/v1/me/referrals").catch(failed),
  ]);
  if (!creator.data) return { code: creator.code };
  if (!mine.data) return { code: mine.code };
  if (!open.data) return { code: open.code };
  if (!signed.data) return { code: signed.code };
  if (!paid.data) return { code: paid.code };
  if (!referrals.data) return { code: referrals.code };

  const works: Work[] = [];
  const active = signed.data.contracts.filter(({ status }) => status === "active");
  const answers = await Promise.all(active.map(({ id }) => Promise.all([
    callApi<Pick<Work, "deliverables">>(`/api/v1/contracts/${id}/deliverables`).catch(failed),
    callApi<{ periods: Period[] }>(`/api/v1/contracts/${id}/periods`).catch(failed),
  ])));
  for (const [index, [deliverables, periods]] of answers.entries()) {
    if (!deliverables.data) return { code: deliverables.code };
    if (!periods.data) return { code: periods.code };
    const { id, candidacy_id, brand } = active[index];
    const title = mine.data.candidacies.find((candidacy) => candidacy.id === candidacy_id)?.campaign.title ?? "";
    works.push({ id, title, brand, ...deliverables.data, ...periods.data });
  }
  return {
    data: {
      creator: creator.data, ...mine.data, ...open.data, ...signed.data, ...paid.data,
      referrals: referrals.data, works, readAt: Date.now(),
    },
  };
}

/** The home of a signed-in creator: the layout of the demo, with their own data. */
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

  const { creator, candidacies, campaigns, contracts, payouts, referrals, works, readAt } = data.data;
  const count = (rows: { status: string }[], status: string) => rows.filter((row) => row.status === status).length;
  const invitations = candidacies.filter(({ status }) => status === "invited");
  const pending = count(candidacies, "pending");
  const toSign = count(contracts, "pending_signature");
  const mySignature = contracts.filter((contract) => waitsFor(contract, "creator")).length;
  const due = upcoming(works, readAt);
  const late = lateWithoutChanges(due).length;
  const changes = changesRequested(works);
  const { paid, onTheWay, agreed } = earnings(payouts, works);
  const dayOf = (date: string) => new Date(date)
    .toLocaleDateString(es ? "es-MX" : "en-US", { weekday: "short", day: "numeric", month: "short" });
  const answered = new Set(candidacies.map(({ campaign_id }) => campaign_id));
  const fresh = campaigns.filter(({ id }) => !answered.has(id)).slice(0, 4);
  const payoutTask: { title: Text; body: Text } | false = payout.state
    ? payoutTexts[payout.state].action !== undefined && payoutTexts[payout.state]
    : { title: ["We could not check your payout account", "No pudimos revisar tu cuenta de pago"], body: ["Open Payouts to try again.", "Abre Pagos para intentar de nuevo."] };

  const signUpTasks: Record<string, { title: Text; body: Text }> = {
    onboarding: {
      title: ["Send your profile for review", "Envía tu perfil a revisión"],
      body: ["You can apply to campaigns once it is approved.", "Podrás postularte a campañas cuando lo aprobemos."],
    },
    in_review: {
      title: ["Your profile is under review", "Tu perfil está en revisión"],
      body: ["You can apply to campaigns once it is approved.", "Podrás postularte a campañas cuando lo aprobemos."],
    },
  };
  const signUpTask = signUpTasks[creator.status];

  const kpis: { label: Text; value: number | string; sub: Text; card: string; icon: string; Icon: typeof Send }[] = [
    {
      label: ["Applications", "Postulaciones"], value: pending, Icon: Send,
      sub: pending ? ["Under review by the brand", "En revisión por la marca"] : ["None under review", "Ninguna en revisión"],
      card: styles.kpiCardBlue, icon: styles.kpiIconBlue,
    },
    {
      label: ["Active contracts", "Contratos activos"], value: works.length, Icon: FileText,
      sub: toSign ? [`${toSign} waiting for signatures`, `${toSign} por firmar`] : ["None waiting for signatures", "Ninguno por firmar"],
      card: styles.kpiCardIndigo, icon: styles.kpiIconIndigo,
    },
    {
      label: ["Paid to your bank", "Pagado a tu banco"], value: pesos(paid, lang), Icon: Wallet,
      sub: onTheWay ? [`${pesos(onTheWay, 0)} on its way`, `${pesos(onTheWay, 1)} en camino`]
        : agreed ? [`${pesos(agreed, 0)} agreed, before fees`, `${pesos(agreed, 1)} por cobrar, antes de comisiones`]
          : ["Nothing to collect yet", "Todavía nada por cobrar"],
      card: styles.kpiCardGreen, icon: styles.kpiIconGreen,
    },
  ];

  async function copyReferral() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/brand-profile?ref=${encodeURIComponent(referrals.referral_code)}`);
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
        <div className={styles.queueColumn}>
          {due.length > 0 && (
            <section className={styles.queueColumn} aria-labelledby="home-deliveries">
              <div className={styles.sectionHead}>
                <h2 id="home-deliveries">{es ? "Próximas entregas" : "Upcoming deliveries"}</h2>
                {due.length > shown && (
                  <span className={styles.railNote}>{es ? `${shown} de ${due.length}` : `${shown} of ${due.length}`}</span>
                )}
              </div>
              <ul className={styles.dayList}>
                {due.slice(0, shown).map(({ id, contractId, title, brand, sequence, status, due_at, urgent }) => (
                  <li key={id}>
                    <Link href={`/app/creator/contracts?contract=${contractId}`} className={`${styles.postCard} ${styles.campaignCard}`}>
                      <BrandThumb brand={brand} />
                      <div className={styles.postBody}>
                        <p className={styles.postCaption}>{title}</p>
                        <div className={styles.postMeta}>
                          <span className={styles.postBrand}>{brand.name}</span>
                          <span className={styles.metaDot} aria-hidden="true">·</span>
                          <span className={styles.postTime}>
                            <Clock3 size={12} aria-hidden="true" />
                            <time dateTime={due_at}>{dayOf(due_at)}</time>
                          </span>
                          <span className={styles.metaDot} aria-hidden="true">·</span>
                          <span className={styles.postBrand}>{`Video ${sequence}`}</span>
                        </div>
                      </div>
                      <div className={styles.postRight}>
                        {urgent && (
                          <span className={`${hub.chip} ${hub.chip_changes}`}>
                            {status === "changes_requested" ? (es ? "Pide cambios" : "Changes requested") : (es ? "Atrasada" : "Late")}
                          </span>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.queueColumn} aria-labelledby="home-campaigns">
            <div className={styles.sectionHead}>
              <h2 id="home-campaigns">{es ? "Campañas para ti" : "Campaigns for you"}</h2>
              <Link href={campaignsPath} className={styles.textLink}>{es ? "Ver todas" : "See all"}</Link>
            </div>
            {fresh.length === 0 && (
              <div className={hub.empty}>
                <strong>{signUpTask
                  ? es ? "Verás las campañas cuando aprobemos tu perfil" : "You will see the campaigns once your profile is approved"
                  : es ? "No hay campañas nuevas para tu nivel" : "No new campaigns for your level"}</strong>
                {!signUpTask && <p>{es ? "Cuando una marca publique una, aparecerá aquí." : "When a brand publishes one, it will show up here."}</p>}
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
        </div>

        <aside className={`${styles.railColumn} ${styles.railSplit}`}>
          <section className={styles.railCard} aria-labelledby="home-today">
            <div className={styles.railCardHead}><h2 id="home-today">{es ? "Pendientes" : "Needs attention"}</h2></div>
            {!signUpTask && !payoutTask && !late && changes.length === 0 && !mySignature && invitations.length === 0 && (
              <p className={styles.railNote}>{es ? "Todo al día. No tienes nada pendiente." : "All caught up. Nothing is waiting for you."}</p>
            )}
            <div className={`${styles.actionList} ${styles.actionWrap}`}>
              {signUpTask && (
                <Link href="/onboarding?role=creator" className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconViolet}`} aria-hidden="true"><Sparkles size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{signUpTask.title[lang]}</strong>
                    <span>{signUpTask.body[lang]}</span>
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              )}
              {changes.map(({ id, contractId, title, brand, sequence, version, comment }) => (
                <Link key={id} href={`/app/creator/contracts?contract=${contractId}`} className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconBlue}`} aria-hidden="true"><UploadCloud size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{`${brand.name} · ${es ? `Subir V${version}` : `Upload V${version}`}`}</strong>
                    <span>{`${title} · Video ${sequence}`}</span>
                    {comment && <span className="line-clamp-3">{comment}</span>}
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              ))}
              {late > 0 && (
                <a href="#home-deliveries" className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconViolet}`} aria-hidden="true"><Clapperboard size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{es ? `${late} ${late === 1 ? "entrega atrasada" : "entregas atrasadas"}` : `${late} late ${late === 1 ? "delivery" : "deliveries"}`}</strong>
                    <span>{es ? "Ya pasó la fecha de entrega." : "Past the due date."}</span>
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </a>
              )}
              {mySignature > 0 && (
                <Link href="/app/creator/contracts" className={styles.actionRow}>
                  <span className={`${styles.actionIcon} ${styles.iconBlue}`} aria-hidden="true"><FileText size={16} /></span>
                  <div className={styles.actionCopy}>
                    <strong>{es ? `${mySignature} ${mySignature === 1 ? "contrato espera" : "contratos esperan"} tu firma` : `${mySignature} ${mySignature === 1 ? "contract waits" : "contracts wait"} for your signature`}</strong>
                    <span>{es ? "Léelo antes de firmar." : "Read it before you sign."}</span>
                  </div>
                  <ArrowRight size={15} className={styles.rowArrow} aria-hidden="true" />
                </Link>
              )}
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

          <CreatorPublicPageCard username={creator.username} status={creator.status} />

          <section className={styles.railCard} aria-labelledby="home-referral">
            <div className={styles.railCardHead}><h2 id="home-referral">{es ? "Invita a una marca" : "Invite a brand"}</h2></div>
            <p className={styles.railNote}>
              {es ? "Tu enlace abre el registro de la marca con tu código puesto." : "Your link opens the brand sign-up with your code filled in."}
            </p>
            <div className={styles.shareRow}>
              <span className={styles.shareText}>{referrals.referral_code}</span>
              <button type="button" className={styles.iconCopyBtn} onClick={copyReferral}
                aria-label={es ? "Copiar tu enlace" : "Copy your link"}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              </button>
            </div>
            <span role="status" className="sr-only">{copied && (es ? "Enlace copiado" : "Link copied")}</span>
            {referrals.brands.length > 0 && (
              <ul className={`${styles.actionList} ${styles.actionWrap}`} aria-label={es ? "Marcas que invitaste" : "Brands you invited"}>
                {referrals.brands.map((brand) => (
                  <li key={brand.id} className={`${styles.actionRow} ${styles.still}`}>
                    <span className={`${styles.actionIcon} ${styles.iconBlue}`} aria-hidden="true"><Store size={16} /></span>
                    <div className={styles.actionCopy}>
                      <strong>{brand.name}</strong>
                      <span>{bonusText(brand, pesos(brand.referral_bonus?.amount_cents ?? 0, lang))[lang]}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

/** The logo of a brand, or its initial when there is none or it does not load. */
function BrandThumb({ brand }: { brand: Brand }) {
  const [failed, setFailed] = useState<string | null>(null);
  const logo = brand.logo_url;
  if (logo && logo !== failed) {
    return (
      // A signed URL to storage, so the image optimiser cannot fetch it.
      <Image
        src={logo}
        alt=""
        width={48}
        height={48}
        unoptimized
        className="w-full aspect-square rounded-xl object-cover bg-subtle"
        onError={() => setFailed(logo)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="w-full aspect-square rounded-xl grid place-items-center bg-action-tint text-action text-sm font-semibold"
    >
      {[...brand.name.trim()][0]?.toUpperCase() ?? ""}
    </span>
  );
}
