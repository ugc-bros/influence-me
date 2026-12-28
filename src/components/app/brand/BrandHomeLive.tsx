"use client";

import Link from "next/link";
import { ArrowRight, FilePen, Megaphone, Plus } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import { kinds, pesos } from "@/lib/brand-onboarding";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import { PageHeader } from "./bits";
import { useBrands } from "./BrandProfileCard";
import { marketplace, StatusChip, useMarketCampaigns } from "./MarketCampaigns";
import hub from "./hub.module.css";
import styles from "./home.module.css";

/** The home of a signed-in account: its brand and its campaigns, read from the API. */
export function BrandHomeLive({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { brand, loaded, code: brandCode, onRetry } = useBrands(account);
  const { data, isFetching, refetch } = useMarketCampaigns(brand?.id);
  const campaigns = data?.data?.campaigns;
  const drafts = campaigns?.filter(({ status }) => status === "draft") ?? [];
  const published = campaigns?.filter(({ status }) => status === "published") ?? [];
  const current = campaigns?.filter(({ status }) => status !== "archived") ?? [];

  return (
    <div className={hub.page}>
      <PageHeader
        title={brand ? (es ? `Hola, ${brand.name}` : `Hi, ${brand.name}`) : es ? "Inicio" : "Home"}
        meta={campaigns && [
          es ? `${published.length} ${published.length === 1 ? "campaña publicada" : "campañas publicadas"}` : `${published.length} published ${published.length === 1 ? "campaign" : "campaigns"}`,
          es ? `${drafts.length} ${drafts.length === 1 ? "borrador" : "borradores"}` : `${drafts.length} ${drafts.length === 1 ? "draft" : "drafts"}`,
        ]}
        actions={brand && (
          <Link href={`${marketplace}/new`} className={hub.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={hub.limeAccent} aria-hidden="true" />
            <span>{es ? "Nueva campaña" : "New campaign"}</span>
          </Link>
        )}
      />

      {!loaded && <Loading code={brandCode} what={["your brand", "tu marca"]} onRetry={onRetry} />}
      {!brand && loaded && (
        <div className={hub.empty}>
          <strong>{es ? "Esta cuenta todavía no tiene una marca." : "This account does not have a brand yet."}</strong>
          <Link href="/onboarding?role=brand" className={hub.primaryBtn}>{es ? "Crear tu marca" : "Create your brand"}</Link>
        </div>
      )}
      {brand && !campaigns && (
        <Loading code={isFetching ? undefined : data?.code} what={["your campaigns", "tus campañas"]} onRetry={() => refetch()} />
      )}

      {campaigns?.length === 0 && (
        <div className={hub.empty}>
          <strong>{es ? "Todavía no tienes campañas" : "You do not have campaigns yet"}</strong>
          <p>
            {es
              ? "Crea un borrador, publícalo y los creadores podrán verlo."
              : "Create a draft, publish it and creators will be able to see it."}
          </p>
          <Link href={`${marketplace}/new`} className={hub.primaryBtn}>{es ? "Crear campaña" : "Create campaign"}</Link>
        </div>
      )}

      {campaigns && campaigns.length > 0 && (
        <>
          <section className={hub.card} aria-labelledby="home-today">
            <div className={hub.cardHead}>
              <h2 id="home-today">{es ? "Para hoy" : "For today"}</h2>
            </div>
            {drafts.length === 0 ? (
              <div className={hub.empty}>
                <strong>{es ? "Todo al día" : "All caught up"}</strong>
                <p>{es ? "No tienes borradores por publicar." : "You have no drafts to publish."}</p>
              </div>
            ) : (
              <ul className={styles.tasks}>
                {drafts.map(({ id, title, kind, slots }) => (
                  <li key={id} className={styles.task}>
                    <span className={styles.taskIcon} aria-hidden="true"><FilePen size={20} /></span>
                    <div className={styles.taskText}>
                      <strong>{es ? `${title} sigue en borrador` : `${title} is still a draft`}</strong>
                      <span>
                        {kinds[kind].name[lang]} · {slots} {es ? (slots === 1 ? "creador" : "creadores") : slots === 1 ? "creator" : "creators"}
                      </span>
                    </div>
                    <div className={styles.taskActions}>
                      <Link href={`${marketplace}/${id}`} className={hub.quietBtn}>
                        <span>{es ? "Editar y publicar" : "Edit and publish"}</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={hub.card} aria-labelledby="home-campaigns">
            <div className={hub.cardHead}>
              <h2 id="home-campaigns">{es ? "Campañas" : "Campaigns"}</h2>
              <Link href="/app/brand/campaigns" className={hub.textLink}>
                <span>{es ? "Todas" : "All campaigns"}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {current.length === 0 && <p className={hub.muted}>{es ? "Todas tus campañas están archivadas." : "All your campaigns are archived."}</p>}
            <ul className={styles.campaigns}>
              {current.map((campaign) => (
                <li key={campaign.id}>
                  <Link href={`${marketplace}/${campaign.id}`} className={styles.campaign}>
                    <span className={styles.campaignIcon} aria-hidden="true"><Megaphone size={18} /></span>
                    <span className={styles.campaignName}>
                      <strong>{campaign.title}</strong>
                      <span>
                        {kinds[campaign.kind].name[lang]} · {pesos(campaign.offered_amount_cents, lang)} · {campaign.slots}{" "}
                        {es ? (campaign.slots === 1 ? "creador" : "creadores") : campaign.slots === 1 ? "creator" : "creators"}
                      </span>
                    </span>
                    <span><StatusChip status={campaign.status} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
