"use client";

import { createContext, useContext, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { Loading } from "@/app/onboarding/CreatorParts";
import { statuses, type Status } from "@/lib/campaign-form";
import { useLocale } from "@/lib/i18n";
import { useAccount, type Account } from "@/lib/use-account";
import { useBrands } from "./BrandProfileCard";
import { marketplace, useMarketCampaigns } from "./MarketCampaigns";
import hub from "./hub.module.css";
import styles from "./market.module.css";

const Workspace = createContext<{ account: Account; unsaved: boolean; setUnsaved: (unsaved: boolean) => void } | null>(null);

/** The signed-in account of the frame, and whether the open form has unsaved changes. */
export const useWorkspace = () => useContext(Workspace)!;

export function StatusText({ status }: { status: Status }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  return <span className={`${styles.status} ${styles[status] ?? ""}`}>{statuses[status][lang]}</span>;
}

/** The frame of the campaigns for creators: it needs a signed-in account and keeps the list at hand. */
export function MarketWorkspace({ children }: { children: ReactNode }) {
  const es = useLocale()[0] === "es";
  const account = useAccount();
  const [unsaved, setUnsaved] = useState(false);

  function leave(event: MouseEvent) {
    // A new tab leaves the form as it is.
    if (!unsaved || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (!window.confirm(es ? "Tienes cambios sin guardar. ¿Salir y perderlos?" : "You have unsaved changes. Leave and lose them?")) event.preventDefault();
  }

  return (
    <div className={hub.page}>
      <Link href="/app/brand/campaigns" className={`${hub.textLink} w-fit`} onClick={leave}>
        <ArrowLeft size={14} aria-hidden="true" />{es ? "Todas tus campañas y briefs" : "All your campaigns and briefs"}
      </Link>
      {account.kind === "signed-in" && (
        <Workspace key={account.id} value={{ account, unsaved, setUnsaved }}>
          <div className={styles.layout}>
            <Side account={account} onLeave={leave} />
            <div className={styles.detail}>{children}</div>
          </div>
        </Workspace>
      )}
      {(account.kind === "signed-out" || account.kind === "demo") && (
        <div className={hub.empty}>
          <strong>{es ? "Inicia sesión para ver tus campañas" : "Sign in to see your campaigns"}</strong>
          <Link href="/login" className={hub.primaryBtn}>{es ? "Iniciar sesión" : "Sign in"}</Link>
        </div>
      )}
      {(account.kind === "loading" || account.kind === "error") && (
        <Loading code={account.kind === "error" ? "session" : undefined} what={["your account", "tu cuenta"]} onRetry={() => window.location.reload()} />
      )}
    </div>
  );
}

function Side({ account, onLeave }: { account: Account; onLeave: (event: MouseEvent) => void }) {
  const es = useLocale()[0] === "es";
  const current = useParams<{ campaignId?: string }>().campaignId;
  const { brand } = useBrands(account);
  const { data, isFetching, refetch } = useMarketCampaigns(brand?.id);
  const [all, setAll] = useState(false);
  const campaigns = data?.data?.campaigns;
  // The open screen already says what happens with the brand.
  if (!brand) return <div />;
  const archived = campaigns?.filter(({ status }) => status === "archived") ?? [];
  const rows = [
    ...(campaigns?.filter(({ status }) => status !== "archived") ?? []),
    ...archived.filter(({ id }) => all || id === current),
  ];
  const create = es ? "Crear campaña" : "Create campaign";

  return (
    <aside className={styles.side} aria-label={es ? "Tus campañas" : "Your campaigns"}>
      <div className={styles.sideHead}>
        <h2>{es ? "Campañas" : "Campaigns"}</h2>
        <Link href={`${marketplace}/new`} className={`${hub.iconBtn} ${styles.add}`} aria-label={create} title={create} onClick={onLeave}>
          <Plus size={16} aria-hidden="true" />
        </Link>
      </div>
      {!campaigns && <Loading code={isFetching ? undefined : data?.code} what={["your campaigns", "tus campañas"]} onRetry={() => refetch()} />}
      {campaigns?.length === 0 && <p className={`${hub.muted} text-sm`}>{es ? "Todavía no tienes campañas." : "You do not have campaigns yet."}</p>}
      <ul className={styles.list}>
        {rows.map(({ id, title, status }) => (
          <li key={id}>
            <Link href={`${marketplace}/${id}`} aria-current={id === current ? "page" : undefined} className={styles.row} onClick={onLeave}>
              <strong>{title}</strong>
              <StatusText status={status} />
            </Link>
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <button type="button" aria-expanded={all} className={styles.more} onClick={() => setAll(!all)}>
          {all ? (es ? "Ocultar archivadas" : "Hide archived") : `${es ? "Ver archivadas" : "Show archived"} (${archived.length})`}
        </button>
      )}
    </aside>
  );
}
