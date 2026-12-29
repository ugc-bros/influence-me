"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FilePen, FileText, Megaphone, Plus } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import { callApi } from "@/lib/api-client";
import { kinds, pesos } from "@/lib/brand-onboarding";
import { waitsFor, type Contract } from "@/lib/contract-view";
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
  const signing = useQuery({
    queryKey: ["brand-home-contracts", brand?.id],
    queryFn: () => callApi<{ contracts: Contract[] }>(`/api/v1/brands/${brand?.id}/contracts`).catch(() => ({ data: undefined, code: "internal" })),
    enabled: brand !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
  const contracts = signing.data?.data?.contracts;
  const toSign = contracts?.filter((contract) => waitsFor(contract, "brand")).length ?? 0;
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
            {!contracts && (
              <Loading code={signing.isFetching ? undefined : signing.data?.code} what={["your contracts", "tus contratos"]} onRetry={() => signing.refetch()} />
            )}
            {contracts && drafts.length === 0 && toSign === 0 && (
              <div className={hub.empty}>
                <strong>{es ? "Todo al día" : "All caught up"}</strong>
                <p>{es ? "No tienes contratos por firmar ni borradores por publicar." : "You have no contracts to sign or drafts to publish."}</p>
              </div>
            )}
            {(drafts.length > 0 || toSign > 0) && (
              <ul className={styles.tasks}>
                {toSign > 0 && (
                  <li className={styles.task}>
                    <span className={styles.taskIcon} aria-hidden="true"><FileText size={20} /></span>
                    <div className={styles.taskText}>
                      <strong>{es ? `${toSign} ${toSign === 1 ? "contrato espera" : "contratos esperan"} tu firma` : `${toSign} ${toSign === 1 ? "contract waits" : "contracts wait"} for your signature`}</strong>
                      <span>{es ? "Empieza cuando firman las dos partes." : "The work starts when both sides sign."}</span>
                    </div>
                    <div className={styles.taskActions}>
                      <Link href="/app/brand/contracts" className={hub.quietBtn}>
                        <span>{es ? "Leer y firmar" : "Read and sign"}</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                )}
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
