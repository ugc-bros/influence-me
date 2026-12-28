"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Megaphone, Plus } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { TierBadge } from "@/components/UiBadges";
import { callApi } from "@/lib/api-client";
import { kinds, pesos } from "@/lib/brand-onboarding";
import { statuses, visibilities, type Campaign, type Status } from "@/lib/campaign-form";
import { useLocale } from "@/lib/i18n";
import type { Account } from "@/lib/use-account";
import { useBrands } from "./BrandProfileCard";
import hub from "./hub.module.css";
import styles from "../BrandCampaigns.module.css";

export const marketplace = "/app/brand/campaigns/marketplace";

const chips: Record<Status, string> = {
  draft: hub.chip_planned, published: hub.chip_approved, closed: hub.chip_scheduled, archived: hub.chip_planned,
};

export function StatusChip({ status }: { status: Status }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  return <span className={`${hub.chip} ${chips[status]}`}>{statuses[status][lang]}</span>;
}

export function useMarketCampaigns(brandId?: string) {
  return useQuery({
    queryKey: ["market-campaigns", brandId],
    queryFn: (): Promise<Loaded<{ campaigns: Campaign[] }>> =>
      callApi<{ campaigns: Campaign[] }>(`/api/v1/brands/${brandId}/campaigns`).catch(() => ({ code: "internal" })),
    enabled: brandId !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
}

/** The campaigns that the brand of a signed-in account publishes for creators. */
export function MarketCampaigns({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { brand, loaded, code: brandCode, onRetry } = useBrands(account);
  const { data, isFetching, refetch } = useMarketCampaigns(brand?.id);
  const campaigns = data?.data?.campaigns;

  return (
    <section className={hub.card} aria-labelledby="market-campaigns">
      <div className={hub.cardHead}>
        <div>
          <h2 id="market-campaigns">{es ? "Campañas para creadores" : "Campaigns for creators"}</h2>
          <p className={hub.headerSub}>
            {es ? "Crea un borrador, publícalo y ciérralo cuando termines." : "Create a draft, publish it and close it when you are done."}
          </p>
        </div>
        {brand && (
          <Link href={`${marketplace}/new`} className={hub.blueBtn}>
            <Plus size={16} aria-hidden="true" />
            <span>{es ? "Crear campaña" : "Create campaign"}</span>
          </Link>
        )}
      </div>

      {brand && campaigns?.length === 0 && (
        <p className={hub.muted}>{es ? "Todavía no tienes campañas." : "You do not have campaigns yet."}</p>
      )}
      {brand && campaigns && campaigns.length > 0 && (
        <div className={styles.grid}>
          {campaigns.map((campaign) => (
            <article key={campaign.id} className={`${styles.card} ${styles.savedCard}`}>
              <Link href={`${marketplace}/${campaign.id}`} className={styles.cardLink}>
                <span className={`${styles.thumb} ${styles.briefThumb}`} aria-hidden="true"><Megaphone size={26} /></span>
                <span className={styles.body}>
                  <span className={styles.chips}>
                    <StatusChip status={campaign.status} />
                    <TierBadge tier={campaign.min_level} />
                  </span>
                  <strong className={styles.title}>{campaign.title}</strong>
                  <span className={styles.meta}>{kinds[campaign.kind].name[lang]} · {visibilities[campaign.visibility][lang]}</span>
                </span>
              </Link>
              <dl className={styles.stats}>
                <div>
                  <dt>{es ? "Tarifa por creador" : "Rate per creator"}</dt>
                  <dd>{pesos(campaign.offered_amount_cents, lang)}</dd>
                </div>
                <div>
                  <dt>{es ? "Creadores que buscas" : "Creators you want"}</dt>
                  <dd>{campaign.slots}</dd>
                </div>
              </dl>
              <Link href={`${marketplace}/${campaign.id}`} className={styles.next}>
                <span>
                  {campaign.status === "draft"
                    ? es ? "Editar y publicar" : "Edit and publish"
                    : es ? "Ver campaña" : "View campaign"}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
      {!brand && loaded && (
        <>
          <p className={hub.muted}>{es ? "Esta cuenta todavía no tiene una marca." : "This account does not have a brand yet."}</p>
          <Link href="/onboarding?role=brand" className={hub.textLink}>{es ? "Crear tu marca" : "Create your brand"}</Link>
        </>
      )}
      {!loaded && <Loading code={brandCode} what={["your brand", "tu marca"]} onRetry={onRetry} />}
      {brand && !campaigns && (
        <Loading code={isFetching ? undefined : data?.code} what={["your campaigns", "tus campañas"]} onRetry={() => refetch()} />
      )}
    </section>
  );
}
