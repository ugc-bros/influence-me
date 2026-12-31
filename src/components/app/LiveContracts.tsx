"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, FileText } from "lucide-react";
import { useQueryState } from "nuqs";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import type { Loaded } from "@/components/BrandPage";
import { CloseButton } from "@/components/ui";
import { callApi } from "@/lib/api-client";
import { kinds } from "@/lib/brand-onboarding";
import type { Campaign } from "@/lib/campaign-form";
import { mineFirst, statusText, termsText, waitsFor, type Contract, type Party } from "@/lib/contract-view";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { useAccount, type Account } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import { useBrands } from "./brand/BrandProfileCard";
import home from "./brand/home.module.css";
import hub from "./brand/hub.module.css";
import styles from "./CreatorOpportunities.module.css";
import { Checking } from "./SampleOnly";
import { CanvasDeliverables } from "./CanvasDeliverables";
import { ContractDeliverables } from "./ContractDeliverables";
import { ContractPeriods } from "./ContractPeriods";

/** A contract with the name of its campaign and, for the brand, of its creator. */
type Row = Contract & { title: string; creator?: string };
type Document = { text: string; signers: { party: Party; signed_at: string }[] };

const chips: Record<Contract["status"], string> = {
  pending_signature: hub.chip_scheduled, active: hub.chip_approved, paused: hub.chip_review,
  completed: hub.chip_planned, terminated: hub.chip_changes, cancelled: hub.chip_planned,
};

const refusals: Record<string, Text> = {
  permission_required: ["Your role in the brand does not allow signing contracts.", "Tu rol en la marca no permite firmar contratos."],
  contract_not_found: ["We could not find this contract.", "No encontramos este contrato."],
  contract_not_pending: ["This contract no longer waits for signatures.", "Este contrato ya no espera firmas."],
  already_signed: ["Your side already signed this contract.", "Tu parte ya firmó este contrato."],
  brand_not_active: ["The brand has to be active to sign.", "La marca tiene que estar activa para firmar."],
  subscription_not_current: ["The subscription of the brand is not up to date.", "La suscripción de la marca no está al corriente."],
  contract_after_subscription: ["The contract would end after the subscription of the brand.", "El contrato terminaría después de la suscripción de la marca."],
  active_contract_limit_reached: ["The brand reached the active contracts of its plan.", "La marca llegó al límite de contratos activos de su plan."],
  creator_suspended: ["The creator cannot take new contracts for now.", "El creador no puede tomar contratos nuevos por ahora."],
  creator_contract_limit_reached: ["The creator reached the active contracts of their level.", "El creador llegó al tope de contratos activos de su nivel."],
  creator_not_ready: ["To sign you need a verified profile and an active payout account.", "Para firmar necesitas tu perfil verificado y tu cuenta de pago activa."],
};
const failed = () => ({ data: undefined, code: "internal" });

async function loadMine(): Promise<Loaded<Row[]>> {
  const [mine, candidacies] = await Promise.all([
    callApi<{ contracts: Contract[] }>("/api/v1/me/contracts").catch(failed),
    callApi<{ candidacies: { id: string; campaign: Campaign }[] }>("/api/v1/me/candidacies").catch(failed),
  ]);
  if (!mine.data) return { code: mine.code };
  if (!candidacies.data) return { code: candidacies.code };
  const titles = new Map(candidacies.data.candidacies.map(({ id, campaign }) => [id, campaign.title]));
  return { data: mine.data.contracts.map((contract) => ({ ...contract, title: titles.get(contract.candidacy_id) ?? "" })) };
}

async function loadBrand(brandId: string): Promise<Loaded<Row[]>> {
  const [mine, campaigns] = await Promise.all([
    callApi<{ contracts: Contract[] }>(`/api/v1/brands/${brandId}/contracts`).catch(failed),
    callApi<{ campaigns: Campaign[] }>(`/api/v1/brands/${brandId}/campaigns`).catch(failed),
  ]);
  if (!mine.data) return { code: mine.code };
  if (!campaigns.data) return { code: campaigns.code };
  const titles = new Map(campaigns.data.campaigns.map(({ id, title }) => [id, title]));
  // shortcut: one request per campaign with contracts. Put the name in the contract when a brand has dozens.
  const lists = await Promise.all([...new Set(mine.data.contracts.map(({ campaign_id }) => campaign_id))].map((id) =>
    callApi<{ candidacies: { id: string; creator: { display_name: string } }[] }>(`/api/v1/campaigns/${id}/candidacies`).catch(failed)));
  const names = new Map<string, string>();
  for (const { data, code } of lists) {
    if (!data) return { code };
    for (const { id, creator } of data.candidacies) names.set(id, creator.display_name);
  }
  return {
    data: mine.data.contracts.map((contract) => ({
      ...contract, title: titles.get(contract.campaign_id) ?? "", creator: names.get(contract.candidacy_id),
    })),
  };
}

export function ContractsView({ party }: { party: Party }) {
  const account = useAccount();
  const es = useLocale()[0] === "es";
  if (account.kind === "loading") return <Checking />;
  return (
    <div className={hub.page}>
      <PageHeader title={es ? "Contratos" : "Contracts"} />
      {account.kind === "signed-in" && (
        <Suspense fallback={<Checking />}>
          {party === "brand"
            ? <BrandContracts key={account.id} account={account} />
            : <Contracts key={account.id} party="creator" owner={account.id} load={loadMine} />}
        </Suspense>
      )}
      {account.kind === "error" && <Loading code="session" what={["your account", "tu cuenta"]} onRetry={() => window.location.reload()} />}
      {(account.kind === "signed-out" || account.kind === "demo") && (
        <div className={hub.empty}>
          <strong>{es ? "Inicia sesión para ver tus contratos" : "Sign in to see your contracts"}</strong>
          <Link href="/login" className={hub.primaryBtn}>{es ? "Iniciar sesión" : "Sign in"}</Link>
        </div>
      )}
    </div>
  );
}

function BrandContracts({ account }: { account: Account }) {
  const es = useLocale()[0] === "es";
  const { brand, loaded, code, onRetry } = useBrands(account);
  if (brand) return <Contracts party="brand" owner={brand.id} load={() => loadBrand(brand.id)} />;
  if (!loaded) return <Loading code={code} what={["your brand", "tu marca"]} onRetry={onRetry} />;
  return (
    <div className={hub.empty}>
      <strong>{es ? "Esta cuenta todavía no tiene una marca" : "This account does not have a brand yet"}</strong>
      <Link href="/onboarding?role=brand" className={hub.primaryBtn}>{es ? "Crear tu marca" : "Create your brand"}</Link>
    </div>
  );
}

function Contracts({ party, owner, load }: { party: Party; owner: string; load: () => Promise<Loaded<Row[]>> }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["contracts", party, owner],
    queryFn: () => load().catch(failed),
    staleTime: 0,
    gcTime: 0,
  });
  // The query string opens the contract, so a link from the Home can reach it.
  const [openId, setOpenId] = useQueryState("contract");
  const code = isFetching ? undefined : data?.code;

  if (code === "not_creator") {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Esta cuenta todavía no tiene un perfil de creador" : "This account does not have a creator profile yet"}</strong>
        <Link href="/onboarding?role=creator" className={hub.primaryBtn}>{es ? "Crear tu perfil" : "Create your profile"}</Link>
      </div>
    );
  }
  if (!data?.data) return <Loading code={code} what={["your contracts", "tus contratos"]} onRetry={() => refetch()} />;
  if (!data.data.length) {
    return (
      <div className={hub.empty}>
        <strong>{es ? "Todavía no tienes contratos" : "You do not have contracts yet"}</strong>
        <p>
          {party === "brand"
            ? es ? "Cuando aceptes el precio de un creador, su contrato aparecerá aquí." : "When you accept the price of a creator, their contract will show up here."
            : es ? "Cuando una marca acepte tu precio, el contrato aparecerá aquí." : "When a brand accepts your price, the contract will show up here."}
        </p>
      </div>
    );
  }
  const open = data.data.find(({ id }) => id === openId);

  return (
    <>
      <ul className={home.tasks}>
        {mineFirst(data.data, party).map((contract) => (
          <li key={contract.id} className={home.task}>
            <span className={home.taskIcon} aria-hidden="true"><FileText size={20} /></span>
            <div className={home.taskText}>
              <strong>{nameOf(contract)}</strong>
              <span>{kinds[contract.kind].name[lang]} · {termsText(contract, lang)}</span>
            </div>
            <div className={home.taskActions}>
              <Status contract={contract} party={party} />
              <button type="button" className={waitsFor(contract, party) ? hub.primaryBtn : hub.quietBtn} onClick={() => setOpenId(contract.id)}
                aria-label={`${waitsFor(contract, party) ? (es ? "Leer y firmar" : "Read and sign") : es ? "Leer" : "Read"}: ${nameOf(contract)}`}>
                {waitsFor(contract, party) ? (es ? "Leer y firmar" : "Read and sign") : es ? "Leer" : "Read"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <dialog
          // The native dialog keeps the focus inside and closes with Escape.
          ref={(element) => { if (element && !element.open) element.showModal(); }}
          className={`${styles.drawerBackdrop} ${styles.liveDrawer}`}
          aria-labelledby="contract-title"
          onClose={() => setOpenId(null)}
          onClick={(event) => { if (event.target === event.currentTarget) setOpenId(null); }}
        >
          <Detail contract={open} party={party} onChanged={refetch} onClose={() => setOpenId(null)} />
        </dialog>
      )}
    </>
  );
}

const nameOf = ({ title, creator }: Row) => (creator ? `${creator} · ${title}` : title);

function Status({ contract, party }: { contract: Contract; party: Party }) {
  const lang = useLocale()[0] === "es" ? 1 : 0;
  const chip = waitsFor(contract, party) ? hub.chip_review : chips[contract.status];
  return <span className={`${hub.chip} ${chip}`}>{statusText(contract, party)[lang]}</span>;
}

/** The whole text of the contract, who has signed it and, when it is their turn, the button to sign. */
function Detail({ contract, party, onChanged, onClose }: {
  contract: Row;
  party: Party;
  onChanged: () => Promise<unknown>;
  onClose: () => void;
}) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["contract-document", contract.id],
    queryFn: () => callApi<Document>(`/api/v1/contracts/${contract.id}/document`).catch(failed),
    staleTime: 0,
    gcTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string>();
  const document = data?.data;
  const dateOf = (date: string, format: Intl.DateTimeFormatOptions) => new Date(date).toLocaleString(es ? "es-MX" : "en-US", format);
  // A date without a time is the same day everywhere.
  const dayOf = (day: string) => dateOf(day, { dateStyle: "medium", timeZone: "UTC" });
  const parties: [Party, Text][] = [["brand", ["Brand", "Marca"]], ["creator", ["Creator", "Creador"]]];

  async function sign() {
    if (busy || !window.confirm(es ? "¿Firmar este contrato? No podrás deshacer tu firma." : "Sign this contract? You cannot undo your signature.")) return;
    setBusy(true);
    setRefused(undefined);
    const { data: signed, code } = await callApi<Contract>(`/api/v1/contracts/${contract.id}/sign`, { method: "click" }).catch(failed);
    if (signed) {
      await onChanged();
      // The open dialog would cover the message.
      onClose();
      return void toast.success(signed.status === "active"
        ? es ? "Contrato firmado. Ya está activo." : "Contract signed. It is now active."
        : es ? "Firmaste. Falta la otra parte." : "You signed. The other side is missing.");
    }
    setRefused(code);
    // The answer may not have arrived, or the other side changed it.
    await Promise.all([onChanged(), refetch()]);
    setBusy(false);
  }

  return (
    <aside className={styles.drawerPanel}>
      <div className={styles.drawerHead}>
        <div>
          <Status contract={contract} party={party} />
          <h2 id="contract-title" className={styles.drawerTitle}>{nameOf(contract)}</h2>
        </div>
        <CloseButton onClick={onClose} label={es ? "Cerrar" : "Close"} />
      </div>
      <div className={styles.drawerBody}>
        {!document && <Loading code={isFetching ? undefined : data?.code} what={["the contract", "el contrato"]} onRetry={() => refetch()} />}
        {document && (
          <>
            {!["pending_signature", "cancelled"].includes(contract.status) && (
              <p className={styles.drawerParagraph}>
                {es ? `Del ${dayOf(contract.starts_on)} al ${dayOf(contract.ends_on)}` : `From ${dayOf(contract.starts_on)} to ${dayOf(contract.ends_on)}`}
              </p>
            )}
            {contract.kind === "classic" && !["pending_signature", "cancelled"].includes(contract.status) && (
              <ContractDeliverables contract={contract} party={party} />
            )}
            {contract.kind === "canvas" && !["pending_signature", "cancelled"].includes(contract.status) && (
              <CanvasDeliverables contract={contract} party={party} />
            )}
            {!["pending_signature", "cancelled"].includes(contract.status) && (
              <ContractPeriods contract={contract} party={party} />
            )}
            <div className={styles.drawerSection}>
              <h3 className={styles.drawerOverline}>{es ? "Firmas" : "Signatures"}</h3>
              <ul className="grid gap-1">
                {parties.map(([key, name]) => {
                  const signer = document.signers.find((row) => row.party === key);
                  return (
                    <li key={key} className={styles.drawerParagraph}>
                      <strong>{name[lang]}</strong>:{" "}
                      {signer
                        ? <time dateTime={signer.signed_at}>{es ? "firmó el " : "signed on "}{dateOf(signer.signed_at, { dateStyle: "medium", timeStyle: "short" })}</time>
                        : es ? "sin firmar" : "not signed"}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className={styles.drawerSection}>
              <h3 className={styles.drawerOverline}>{es ? "Documento" : "Document"}</h3>
              {!es && <p className={styles.drawerParagraph}>The contract is written in Spanish.</p>}
              <div lang="es" className={`${styles.drawerParagraph} whitespace-pre-line break-words`}>{document.text}</div>
            </div>
          </>
        )}
      </div>
      {/* Nobody signs a text that did not load. */}
      {document && (waitsFor(contract, party) || refused) && (
        <div className={styles.drawerFoot}>
          {refused && (
            <p role="alert" className="text-sm text-error">
              {(refusals[refused] ?? (["We could not confirm your signature. Please try again.", "No pudimos confirmar tu firma. Inténtalo de nuevo."] as Text))[lang]}
            </p>
          )}
          {refused === "creator_not_ready" && (
            <Link href="/app/creator/earnings" className={hub.textLink}>{es ? "Revisar tu cuenta de pago" : "Check your payout account"}</Link>
          )}
          {waitsFor(contract, party) && (
            <button type="button" className={styles.drawerSubmitBtn} disabled={busy} onClick={sign}>
              <span>{busy ? (es ? "Firmando..." : "Signing...") : es ? "Firmar contrato" : "Sign contract"}</span>
              <ArrowRight size={15} className={styles.limeArrow} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {document && contract.status === "pending_signature" && !waitsFor(contract, party) && !refused && (
        <div className={styles.drawerFoot}>
          <div className={styles.appliedBanner}>
            <Check size={18} aria-hidden="true" />
            <strong>{es ? "Ya firmaste" : "You signed"}</strong>
          </div>
        </div>
      )}
    </aside>
  );
}
