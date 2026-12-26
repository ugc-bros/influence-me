"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  FileCheck2,
  Globe,
  Landmark,
  Loader2,
  Receipt,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import {
  AnimatedNumber,
  CloseButton,
  ComboboxSelect,
  SegmentedControl,
} from "@/components/ui";
import styles from "./CreatorPayouts.module.css";

type PayoutCurrency = "USD" | "MXN" | "EUR";
type PayoutFilter = "all" | "scheduled" | "paid";
type AccountDrawerTab = "bank" | "tax";
type PayoutMethodKind = "spei" | "ach" | "wise";
type TaxFormKind = "rfc" | "w9" | "w8ben";
type MxTaxRegime = "resico" | "actividad" | "plataformas";

interface PayoutRecord {
  id: string;
  reference: string;
  brand: string;
  brandInitials: string;
  brandTone: "violet" | "blue" | "slate" | "rose" | "emerald";
  campaignEn: string;
  campaignEs: string;
  typeEn: string;
  typeEs: string;
  baseUsd: number;
  bonusUsd: number;
  status: "scheduled" | "paid";
  dateEn: string;
  dateEs: string;
  stageLabelEn: string;
  stageLabelEs: string;
}

const FX: Record<PayoutCurrency, { mult: number; symbol: string }> = {
  USD: { mult: 1, symbol: "$" },
  MXN: { mult: 18, symbol: "$" },
  EUR: { mult: 0.92, symbol: "€" },
};

const MX_BANK_OPTIONS = [
  { value: "BBVA México", label: "BBVA México" },
  { value: "Nu México", label: "Nu México" },
  { value: "Santander", label: "Santander" },
  { value: "Banorte", label: "Banorte" },
  { value: "Citibanamex", label: "Citibanamex" },
  { value: "Mercado Pago", label: "Mercado Pago" },
  { value: "HSBC México", label: "HSBC México" },
] as const;

const US_BANK_OPTIONS = [
  { value: "Mercury US", label: "Mercury" },
  { value: "Chase Bank", label: "Chase" },
  { value: "Bank of America", label: "Bank of America" },
  { value: "Citibank US", label: "Citibank" },
] as const;

const PAYOUT_RECORDS: readonly PayoutRecord[] = [
  {
    id: "pay-1",
    reference: "ONS-2026-1229",
    brand: "Orbit Notes",
    brandInitials: "ON",
    brandTone: "violet",
    campaignEn: "App Walkthrough · V2",
    campaignEs: "Demo de app · V2",
    typeEn: "Classic UGC · 4 videos",
    typeEs: "UGC clásico · 4 videos",
    baseUsd: 228,
    bonusUsd: 0,
    status: "scheduled",
    dateEn: "Dec 29",
    dateEs: "29 dic",
    stageLabelEn: "Day 9 scheduled",
    stageLabelEs: "Programado Día 9",
  },
  {
    id: "pay-2",
    reference: "ONS-2026-1231",
    brand: "Kora Fit",
    brandInitials: "KF",
    brandTone: "blue",
    campaignEn: "Daily Recovery Canvas",
    campaignEs: "Canvas de recuperación",
    typeEn: "Canvas Retainer + CPM bonus",
    typeEs: "Retainer Canvas + bono CPM",
    baseUsd: 500,
    bonusUsd: 48.6,
    status: "scheduled",
    dateEn: "Jan 2",
    dateEs: "2 ene",
    stageLabelEn: "Accruing views",
    stageLabelEs: "Sumando vistas",
  },
  {
    id: "pay-3",
    reference: "ONS-2026-1218",
    brand: "Parlate",
    brandInitials: "PA",
    brandTone: "slate",
    campaignEn: "Voice AI Launch Pack",
    campaignEs: "Pack lanzamiento IA",
    typeEn: "Classic UGC · 3 videos",
    typeEs: "UGC clásico · 3 videos",
    baseUsd: 330,
    bonusUsd: 0,
    status: "paid",
    dateEn: "Dec 18",
    dateEs: "18 dic",
    stageLabelEn: "Paid",
    stageLabelEs: "Pagado",
  },
  {
    id: "pay-4",
    reference: "ONS-2026-1204",
    brand: "Luma Glow",
    brandInitials: "LG",
    brandTone: "rose",
    campaignEn: "Mineral SPF Reels",
    campaignEs: "Reels SPF mineral",
    typeEn: "Canvas Retainer + CPM bonus",
    typeEs: "Retainer Canvas + bono CPM",
    baseUsd: 420,
    bonusUsd: 36.4,
    status: "paid",
    dateEn: "Dec 4",
    dateEs: "4 dic",
    stageLabelEn: "Paid",
    stageLabelEs: "Pagado",
  },
  {
    id: "pay-5",
    reference: "ONS-2026-1122",
    brand: "Noma Matcha",
    brandInitials: "NM",
    brandTone: "emerald",
    campaignEn: "Morning Ritual · 2 Cuts",
    campaignEs: "Ritual matutino · 2 clips",
    typeEn: "Classic UGC · 2 videos",
    typeEs: "UGC clásico · 2 videos",
    baseUsd: 180,
    bonusUsd: 0,
    status: "paid",
    dateEn: "Nov 22",
    dateEs: "22 nov",
    stageLabelEn: "Paid",
    stageLabelEs: "Pagado",
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorPayouts() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [currency, setCurrency] = useState<PayoutCurrency>("USD");
  const [filter, setFilter] = useState<PayoutFilter>("all");
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [receiptClosing, setReceiptClosing] = useState(false);

  // Slide-over Bank & Tax right drawer + real structured validation & verification
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const [drawerTab, setDrawerTab] = useState<AccountDrawerTab>("bank");

  // Saved verified state shown on main Payouts page
  const [savedMethod, setSavedMethod] = useState<PayoutMethodKind>("spei");
  const [savedBankSummary, setSavedBankSummary] = useState(
    "BBVA México · •••• 4821",
  );
  const [savedTaxForm, setSavedTaxForm] = useState<TaxFormKind>("rfc");

  // Editable draft fields inside the drawer
  const [draftMethod, setDraftMethod] = useState<PayoutMethodKind>("spei");
  const [holderName, setHolderName] = useState("Daniela Rivera");
  const [mxBank, setMxBank] = useState("BBVA México");
  const [clabe, setClabe] = useState("012180015482904821");
  const [usBank, setUsBank] = useState("Mercury US");
  const [achRouting, setAchRouting] = useState("021000021");
  const [achAccount, setAchAccount] = useState("44890219104");
  const [wiseEmail, setWiseEmail] = useState("daniela@onset.app");
  const [bankVerified, setBankVerified] = useState(true);
  const [verifyingBank, setVerifyingBank] = useState(false);

  const [draftTaxForm, setDraftTaxForm] = useState<TaxFormKind>("rfc");
  const [legalName, setLegalName] = useState("Daniela Rivera Gómez");
  const [taxId, setTaxId] = useState("RIVD970418MX8");
  const [mxRegime, setMxRegime] = useState<MxTaxRegime>("resico");
  const [taxVerified, setTaxVerified] = useState(true);
  const [verifyingTax, setVerifyingTax] = useState(false);

  const fx = FX[currency];

  function fmtMoney(usd: number) {
    const val = usd * fx.mult;
    return `${fx.symbol}${val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function closeReceipt() {
    if (!receiptId || receiptClosing) return;
    setReceiptClosing(true);
    window.setTimeout(() => {
      setReceiptId(null);
      setReceiptClosing(false);
    }, 180);
  }

  function openAccountDrawer(tab: AccountDrawerTab) {
    setDrawerClosing(false);
    setDrawerTab(tab);
    setDrawerOpen(true);
  }

  function closeAccountDrawer() {
    if (!drawerOpen || drawerClosing || verifyingBank || verifyingTax) return;
    setDrawerClosing(true);
    window.setTimeout(() => {
      setDrawerOpen(false);
      setDrawerClosing(false);
    }, 180);
  }

  useEffect(() => {
    if (!receiptId && !drawerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (receiptId) {
          setReceiptClosing(true);
          window.setTimeout(() => {
            setReceiptId(null);
            setReceiptClosing(false);
          }, 180);
        }
        if (drawerOpen && !verifyingBank && !verifyingTax) {
          setDrawerClosing(true);
          window.setTimeout(() => {
            setDrawerOpen(false);
            setDrawerClosing(false);
          }, 180);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [receiptId, drawerOpen, verifyingBank, verifyingTax]);

  const activeProfile =
    profile.creatorProfiles.find(
      (p) => p.id === profile.activeCreatorProfileId,
    ) ?? profile.creatorProfiles[0];
  const displayHandle =
    activeProfile?.handle.replace(/^@/, "") || profile.creatorHandle;

  const visibleRecords = useMemo(() => {
    if (filter === "all") return PAYOUT_RECORDS;
    return PAYOUT_RECORDS.filter((r) => r.status === filter);
  }, [filter]);

  const scheduledCount = PAYOUT_RECORDS.filter(
    (r) => r.status === "scheduled",
  ).length;
  const paidCount = PAYOUT_RECORDS.filter((r) => r.status === "paid").length;

  const activeReceipt = receiptId
    ? (PAYOUT_RECORDS.find((r) => r.id === receiptId) ?? null)
    : null;

  // Live validation checks
  const clabeDigits = clabe.replace(/\D/g, "");
  const routingDigits = achRouting.replace(/\D/g, "");
  const accountDigits = achAccount.replace(/\D/g, "");
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wiseEmail.trim());
  const holderValid = holderName.trim().length >= 3;

  const bankFormatValid =
    holderValid &&
    (draftMethod === "spei"
      ? clabeDigits.length === 18
      : draftMethod === "ach"
        ? routingDigits.length === 9 && accountDigits.length >= 6
        : emailValid);

  const cleanTaxId = taxId.trim().toUpperCase();
  const taxFormatValid =
    legalName.trim().length >= 3 &&
    (draftTaxForm === "rfc"
      ? /^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/.test(cleanTaxId)
      : draftTaxForm === "w9"
        ? cleanTaxId.replace(/\D/g, "").length === 9
        : cleanTaxId.length >= 6);

  function computeDraftSummary(): string {
    if (draftMethod === "spei") {
      return `${mxBank} · •••• ${clabeDigits.slice(-4) || "0000"}`;
    }
    if (draftMethod === "ach") {
      return `${usBank} · •••• ${accountDigits.slice(-4) || "0000"}`;
    }
    return `Wise · ${wiseEmail.trim()}`;
  }

  function handleVerifyBank() {
    if (!bankFormatValid || verifyingBank) return;
    setVerifyingBank(true);
    window.setTimeout(() => {
      setVerifyingBank(false);
      setBankVerified(true);
      toast.success(
        es
          ? "Titularidad bancaria verificada correctamente"
          : "Bank ownership verified successfully",
      );
    }, 680);
  }

  function handleVerifyTax() {
    if (!taxFormatValid || verifyingTax) return;
    setVerifyingTax(true);
    window.setTimeout(() => {
      setVerifyingTax(false);
      setTaxVerified(true);
      toast.success(
        es
          ? "Identificador fiscal validado correctamente"
          : "Tax ID verified successfully",
      );
    }, 650);
  }

  function handleSaveDrawer(e: FormEvent) {
    e.preventDefault();
    if (drawerTab === "bank") {
      if (!bankFormatValid) return;
      if (!bankVerified) {
        setVerifyingBank(true);
        window.setTimeout(() => {
          setVerifyingBank(false);
          setBankVerified(true);
          setSavedMethod(draftMethod);
          setSavedBankSummary(computeDraftSummary());
          closeAccountDrawer();
          toast.success(
            es
              ? "Cuenta verificada y guardada para tus cobros Día 9"
              : "Account verified and saved for Day 9 payouts",
          );
        }, 680);
        return;
      }
      setSavedMethod(draftMethod);
      setSavedBankSummary(computeDraftSummary());
      closeAccountDrawer();
      toast.success(
        es ? "Cuenta de cobro guardada" : "Payout account saved",
      );
      return;
    }

    if (!taxFormatValid) return;
    if (!taxVerified) {
      setVerifyingTax(true);
      window.setTimeout(() => {
        setVerifyingTax(false);
        setTaxVerified(true);
        setSavedTaxForm(draftTaxForm);
        closeAccountDrawer();
        toast.success(
          es
            ? "Perfil fiscal verificado y guardado"
            : "Tax profile verified and saved",
        );
      }, 650);
      return;
    }
    setSavedTaxForm(draftTaxForm);
    closeAccountDrawer();
    toast.success(es ? "Datos fiscales guardados" : "Tax profile saved");
  }

  function handleExportCsv() {
    const header = "Reference,Brand,Campaign,Status,NetUSD";
    const rows = PAYOUT_RECORDS.map(
      (r) =>
        `${r.reference},"${r.brand}","${r.campaignEn}",${r.status},${(r.baseUsd + r.bonusUsd).toFixed(2)}`,
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `onset-payouts-${displayHandle}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(
      es ? "Historial descargado (CSV)" : "Payout history exported (CSV)",
    );
  }

  const taxLabels: Record<TaxFormKind, { en: string; es: string }> = {
    rfc: { en: "RFC · Mexico", es: "RFC · México" },
    w9: { en: "W-9 · United States", es: "W-9 · Estados Unidos" },
    w8ben: { en: "W-8BEN · International", es: "W-8BEN · Internacional" },
  };

  return (
    <div className={styles.page}>
      {/* Clean Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.titleLine}>
            <h1>{es ? "Pagos" : "Payouts"}</h1>
            <span className={styles.escrowPill}>
              <ShieldCheck size={12} aria-hidden="true" />
              <span>{es ? "0% comisión" : "0% creator fee"}</span>
            </span>
          </div>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{displayHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {es
                ? "Cobros automáticos cada Día 9 directo a tu cuenta"
                : "Automatic Day 9 transfers directly to your account"}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          <SegmentedControl
            label={es ? "Moneda" : "Display currency"}
            variant="studio"
            size="sm"
            value={currency}
            onChange={setCurrency}
            options={[
              { value: "USD" as const, label: "USD" },
              { value: "MXN" as const, label: "MXN" },
              { value: "EUR" as const, label: "EUR" },
            ]}
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className={styles.ghostBtn}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => openAccountDrawer("bank")}
            className={styles.primaryBtn}
          >
            <Landmark size={15} className={styles.limeAccent} />
            <span>{es ? "Cuenta y fiscal" : "Bank & Tax"}</span>
          </button>
        </div>
      </header>

      {/* Top 3 Tinted Horizontal KPI Cards */}
      <section className={styles.kpiCards} aria-label="Payout summary">
        <article className={`${styles.kpiCard} ${styles.kpiCardGreen}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`}>
            <ShieldCheck size={18} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Próximo pago" : "Next payout"}
              </span>
              <span className={styles.greenPill}>
                {es ? "29 dic · Día 9" : "Dec 29 · Day 9"}
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber value={228} format={fmtMoney} />
              </strong>
              <span className={styles.kpiUnit}>{currency}</span>
            </div>
            <span className={styles.metricSub}>
              Orbit Notes · {savedBankSummary}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`}>
            <TrendingUp size={18} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Este mes" : "This month"}
              </span>
              <span className={styles.bluePill}>
                <Sparkles size={10} />
                <span>
                  +<AnimatedNumber value={48.6} format={fmtMoney} /> CPM
                </span>
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber value={541.5} format={fmtMoney} />
              </strong>
              <span className={styles.kpiUnit}>{currency}</span>
            </div>
            <span className={styles.metricSub}>
              {es ? "2 campañas activas" : "2 active campaigns"}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardIndigo}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconIndigo}`}>
            <Wallet size={18} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Total cobrado" : "Total earned"}
              </span>
              <span className={styles.indigoPill}>
                {es ? "11 pagos" : "11 payouts"}
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber value={2890} format={fmtMoney} />
              </strong>
              <span className={styles.kpiUnit}>{currency}</span>
            </div>
            <span className={styles.metricSub}>
              {es ? "100% a tiempo" : "100% on-time releases"}
            </span>
          </div>
        </article>
      </section>

      {/* Slim Compact Progress Strip + Quick Slide-Over Account Triggers */}
      <section
        className={styles.statusStrip}
        aria-label="Transfer status and payout settings"
      >
        <div className={styles.progressPanel}>
          <div className={styles.progressTop}>
            <div className={styles.progressTitle}>
              <Clock3 size={14} className={styles.cobaltIcon} />
              <strong>
                {es ? "En camino: Orbit Notes" : "Next transfer: Orbit Notes"}
              </strong>
              <span className={styles.progressAmt}>
                <AnimatedNumber value={228} format={fmtMoney} />
              </span>
            </div>
            <span className={styles.progressEta}>
              {es ? "Día 5 de 9 · Llega 29 dic" : "Day 5 of 9 · Arrives Dec 29"}
            </span>
          </div>

          <div className={styles.trackWrap}>
            <div className={styles.trackRail} aria-hidden="true">
              <div className={styles.trackFill} style={{ width: "68%" }} />
            </div>
            <div className={styles.milestones}>
              <span className={styles.msDone}>
                <Check size={10} strokeWidth={3} />
                {es ? "D1 Aprobado" : "D1 Approved"}
              </span>
              <span className={styles.msDone}>
                <Check size={10} strokeWidth={3} />
                {es ? "D3 Cerrado" : "D3 Locked"}
              </span>
              <span className={styles.msActive}>
                <span className={styles.msDot} />
                {es ? "D5 En tránsito" : "D5 Clearing"}
              </span>
              <span className={styles.msUpcoming}>
                {es ? "D9 En tu banco" : "D9 Paid"}
              </span>
            </div>
          </div>
        </div>

        <div className={styles.quickTriggers}>
          <button
            type="button"
            onClick={() => openAccountDrawer("bank")}
            className={styles.quickTriggerCard}
          >
            <span className={`${styles.triggerIcon} ${styles.triggerBlue}`}>
              <Building2 size={15} />
            </span>
            <div className={styles.triggerCopy}>
              <span>
                {es ? "Cuenta verificada" : "Verified account"} ·{" "}
                {savedMethod.toUpperCase()}
              </span>
              <strong>{savedBankSummary}</strong>
            </div>
            <span className={styles.verifiedMini}>
              <Check size={10} strokeWidth={3} />
            </span>
            <ArrowRight size={14} className={styles.triggerArrow} />
          </button>

          <button
            type="button"
            onClick={() => openAccountDrawer("tax")}
            className={styles.quickTriggerCard}
          >
            <span className={`${styles.triggerIcon} ${styles.triggerGreen}`}>
              <FileCheck2 size={15} />
            </span>
            <div className={styles.triggerCopy}>
              <span>{es ? "Perfil fiscal" : "Tax profile"}</span>
              <strong>
                {es ? taxLabels[savedTaxForm].es : taxLabels[savedTaxForm].en}
              </strong>
            </div>
            <span className={styles.verifiedMini}>
              <Check size={10} strokeWidth={3} />
            </span>
            <ArrowRight size={14} className={styles.triggerArrow} />
          </button>
        </div>
      </section>

      {/* Spacious Full-Width Payout History Card */}
      <section className={styles.ledgerCard} aria-label="Payout history">
        <div className={styles.ledgerHead}>
          <h2>{es ? "Historial de pagos" : "Payout history"}</h2>

          <SegmentedControl
            label={es ? "Filtrar pagos" : "Filter payouts"}
            variant="studio"
            size="sm"
            role="tablist"
            value={filter}
            onChange={setFilter}
            options={[
              {
                value: "all" as const,
                label: es ? "Todos" : "All",
                count: PAYOUT_RECORDS.length,
              },
              {
                value: "scheduled" as const,
                label: es ? "Próximos" : "Scheduled",
                count: scheduledCount,
              },
              {
                value: "paid" as const,
                label: es ? "Pagados" : "Paid",
                count: paidCount,
              },
            ]}
          />
        </div>

        <div className={styles.ledgerList}>
          {visibleRecords.map((row) => {
            const netUsd = row.baseUsd + row.bonusUsd;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setReceiptClosing(false);
                  setReceiptId(row.id);
                }}
                className={styles.ledgerRow}
              >
                <div className={styles.ledgerBrand}>
                  <span
                    className={[
                      styles.brandAvatar,
                      styles[`tone_${row.brandTone}`],
                    ].join(" ")}
                  >
                    {row.brandInitials}
                  </span>
                  <div className={styles.ledgerCopy}>
                    <strong>
                      {row.brand} · {es ? row.campaignEs : row.campaignEn}
                    </strong>
                    <span>{es ? row.typeEs : row.typeEn}</span>
                  </div>
                </div>

                <span className={styles.ledgerDate}>
                  {es ? row.dateEs : row.dateEn}
                </span>

                <span
                  className={[
                    styles.statusPill,
                    row.status === "paid"
                      ? styles.statusPaid
                      : styles.statusScheduled,
                  ].join(" ")}
                >
                  {es ? row.stageLabelEs : row.stageLabelEn}
                </span>

                <div className={styles.amountCol}>
                  <strong>
                    <AnimatedNumber value={netUsd} format={fmtMoney} />
                  </strong>
                  {row.bonusUsd > 0 && (
                    <span className={styles.bonusMini}>
                      +{fmtMoney(row.bonusUsd)} CPM
                    </span>
                  )}
                </div>

                <ArrowRight size={14} className={styles.rowArrow} />
              </button>
            );
          })}
        </div>
      </section>

      {/* Slide-Over Receipt Detail Drawer */}
      {activeReceipt && (
        <div
          className={[
            styles.drawerBackdrop,
            receiptClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeReceipt();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              receiptClosing ? styles.drawerOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <div>
                <span className={styles.overline}>
                  {activeReceipt.reference}
                </span>
                <h2 id="receipt-title">
                  {activeReceipt.brand} ·{" "}
                  {es ? activeReceipt.campaignEs : activeReceipt.campaignEn}
                </h2>
              </div>
              <CloseButton
                onClick={closeReceipt}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <div className={styles.drawerBody}>
              <div className={styles.receiptHero}>
                <span className={styles.overline}>
                  {es ? "Monto neto" : "Net payout"}
                </span>
                <strong>
                  {fmtMoney(activeReceipt.baseUsd + activeReceipt.bonusUsd)}{" "}
                  <span>{currency}</span>
                </strong>
                <span
                  className={[
                    styles.statusPill,
                    activeReceipt.status === "paid"
                      ? styles.statusPaid
                      : styles.statusScheduled,
                  ].join(" ")}
                >
                  {es ? activeReceipt.stageLabelEs : activeReceipt.stageLabelEn}{" "}
                  · {es ? activeReceipt.dateEs : activeReceipt.dateEn}
                </span>
              </div>

              <div className={styles.breakdownList}>
                <div className={styles.breakdownRow}>
                  <span>{es ? "Pago base" : "Base campaign fee"}</span>
                  <strong>{fmtMoney(activeReceipt.baseUsd)}</strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span>{es ? "Bono CPM" : "Verified CPM bonus"}</span>
                  <strong className={styles.bonusText}>
                    +{fmtMoney(activeReceipt.bonusUsd)}
                  </strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span>{es ? "Comisión Onset" : "Onset creator fee"}</span>
                  <strong className={styles.bonusText}>
                    {fmtMoney(0)} (0%)
                  </strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span>{es ? "Cuenta destino" : "Destination"}</span>
                  <strong>{savedBankSummary}</strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span>{es ? "Perfil fiscal" : "Tax form"}</span>
                  <strong>
                    {es ? taxLabels[savedTaxForm].es : taxLabels[savedTaxForm].en}
                  </strong>
                </div>
              </div>
            </div>

            <div className={styles.drawerFoot}>
              <button
                type="button"
                onClick={() => {
                  toast.success(
                    es
                      ? `Recibo ${activeReceipt.reference} descargado`
                      : `Receipt ${activeReceipt.reference} downloaded`,
                  );
                }}
                className={styles.drawerPrimaryBtn}
              >
                <Receipt size={15} className={styles.limeAccent} />
                <span>{es ? "Descargar recibo PDF" : "Download PDF receipt"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Slide-Over Bank Account & Tax Profile Drawer (With Verification!) */}
      {drawerOpen && (
        <div
          className={[
            styles.drawerBackdrop,
            drawerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAccountDrawer();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              drawerClosing ? styles.drawerOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "Configuración de pagos" : "Payout settings"}
                </span>
                <h2 id="account-drawer-title">
                  {es ? "Cuenta bancaria y fiscal" : "Bank account & tax info"}
                </h2>
              </div>
              <CloseButton
                onClick={closeAccountDrawer}
                disabled={verifyingBank || verifyingTax}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <form onSubmit={handleSaveDrawer} className={styles.drawerForm}>
              <div className={styles.drawerBody}>
                <SegmentedControl
                  label={es ? "Sección" : "Section"}
                  variant="studio"
                  size="sm"
                  fullWidth
                  value={drawerTab}
                  onChange={setDrawerTab}
                  options={[
                    {
                      value: "bank" as const,
                      label: es ? "Cuenta de cobro" : "Bank account",
                    },
                    {
                      value: "tax" as const,
                      label: es ? "Datos fiscales" : "Tax profile",
                    },
                  ]}
                />

                {drawerTab === "bank" ? (
                  <>
                    {/* Live Bank Verification Status Banner */}
                    <div
                      className={[
                        styles.verifyBanner,
                        bankVerified
                          ? styles.verifyBannerOk
                          : styles.verifyBannerPending,
                      ].join(" ")}
                    >
                      <span className={styles.verifyIconWrap}>
                        {verifyingBank ? (
                          <Loader2 size={15} className={styles.spinner} />
                        ) : bankVerified ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                      </span>
                      <div className={styles.verifyCopy}>
                        <strong>
                          {verifyingBank
                            ? es
                              ? "Verificando cuenta bancaria..."
                              : "Verifying bank account..."
                            : bankVerified
                              ? es
                                ? "Cuenta verificada y lista"
                                : "Account verified & ready"
                              : es
                                ? "Pendiente de verificación"
                                : "Verification required"}
                        </strong>
                        <span>
                          {bankVerified
                            ? computeDraftSummary()
                            : es
                              ? "Confirma los datos antes de guardar tu método."
                              : "Verify ownership before saving your payout account."}
                        </span>
                      </div>
                      {!bankVerified && (
                        <button
                          type="button"
                          disabled={!bankFormatValid || verifyingBank}
                          onClick={handleVerifyBank}
                          className={styles.verifyMiniBtn}
                        >
                          {es ? "Verificar" : "Verify"}
                        </button>
                      )}
                    </div>

                    {/* Visual Payout Method Picker */}
                    <div className={styles.methodGrid}>
                      {(
                        [
                          {
                            id: "spei",
                            icon: Landmark,
                            title: "SPEI · CLABE (MX)",
                            sub: es ? "0% comisión · Pesos MXN" : "0% fee · Instant MXN",
                          },
                          {
                            id: "ach",
                            icon: Building2,
                            title: "US Bank (ACH)",
                            sub: es
                              ? "Depósito directo en USD"
                              : "Direct USD bank transfer",
                          },
                          {
                            id: "wise",
                            icon: Globe,
                            title: "Wise / PayPal",
                            sub: es
                              ? "Transferencia global rápida"
                              : "Global multi-currency",
                          },
                        ] as const
                      ).map((m) => {
                        const Icon = m.icon;
                        const active = draftMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setDraftMethod(m.id);
                              setBankVerified(m.id === savedMethod);
                            }}
                            className={[
                              styles.methodOption,
                              active ? styles.methodOptionActive : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <span
                              className={[
                                styles.methodTileIcon,
                                active ? styles.methodTileIconActive : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <Icon size={15} />
                            </span>
                            <div className={styles.methodText}>
                              <strong>{m.title}</strong>
                              <span>{m.sub}</span>
                            </div>
                            <span
                              className={[
                                styles.radioRing,
                                active ? styles.radioRingOn : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {active && <Check size={11} strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Account Holder Name */}
                    <div className={styles.field}>
                      <div className={styles.fieldTop}>
                        <label htmlFor="holder-name" className={styles.overline}>
                          {es ? "Titular de la cuenta" : "Account holder name"}
                        </label>
                        <span
                          className={
                            holderValid ? styles.validOk : styles.validWarn
                          }
                        >
                          {holderValid ? (es ? "Válido" : "Valid") : "Min 3"}
                        </span>
                      </div>
                      <input
                        id="holder-name"
                        type="text"
                        value={holderName}
                        onChange={(e) => {
                          setHolderName(e.target.value);
                          setBankVerified(false);
                        }}
                        placeholder="Daniela Rivera"
                        className={styles.input}
                      />
                    </div>

                    {/* Method-Specific Validated Fields */}
                    {draftMethod === "spei" && (
                      <>
                        <div className={styles.field}>
                          <span className={styles.overline}>
                            {es ? "Banco en México" : "Bank in Mexico"}
                          </span>
                          <ComboboxSelect
                            id="mx-bank"
                            ariaLabel={es ? "Banco" : "Bank"}
                            value={mxBank}
                            onChange={(val) => {
                              setMxBank(val);
                              setBankVerified(false);
                            }}
                            options={[...MX_BANK_OPTIONS]}
                            placeholder={es ? "Elegir banco" : "Select bank"}
                            searchPlaceholder={
                              es ? "Buscar banco..." : "Search bank..."
                            }
                          />
                        </div>

                        <div className={styles.field}>
                          <div className={styles.fieldTop}>
                            <label
                              htmlFor="clabe-input"
                              className={styles.overline}
                            >
                              {es ? "CLABE interbancaria (18 dígitos)" : "18-digit CLABE"}
                            </label>
                            <span
                              className={
                                clabeDigits.length === 18
                                  ? styles.validOk
                                  : styles.validWarn
                              }
                            >
                              {clabeDigits.length}/18
                            </span>
                          </div>
                          <input
                            id="clabe-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={18}
                            value={clabeDigits}
                            onChange={(e) => {
                              setClabe(e.target.value.replace(/\D/g, "").slice(0, 18));
                              setBankVerified(false);
                            }}
                            placeholder="012180015482904821"
                            className={styles.inputMono}
                          />
                        </div>
                      </>
                    )}

                    {draftMethod === "ach" && (
                      <>
                        <div className={styles.field}>
                          <span className={styles.overline}>
                            {es ? "Banco en EE. UU." : "US Bank"}
                          </span>
                          <ComboboxSelect
                            id="us-bank"
                            ariaLabel={es ? "Banco" : "Bank"}
                            value={usBank}
                            onChange={(val) => {
                              setUsBank(val);
                              setBankVerified(false);
                            }}
                            options={[...US_BANK_OPTIONS]}
                            placeholder="Select US bank"
                            searchPlaceholder="Search bank..."
                          />
                        </div>

                        <div className={styles.twoFields}>
                          <div className={styles.field}>
                            <div className={styles.fieldTop}>
                              <label
                                htmlFor="ach-routing"
                                className={styles.overline}
                              >
                                Routing
                              </label>
                              <span
                                className={
                                  routingDigits.length === 9
                                    ? styles.validOk
                                    : styles.validWarn
                                }
                              >
                                {routingDigits.length}/9
                              </span>
                            </div>
                            <input
                              id="ach-routing"
                              type="text"
                              inputMode="numeric"
                              maxLength={9}
                              value={routingDigits}
                              onChange={(e) => {
                                setAchRouting(
                                  e.target.value.replace(/\D/g, "").slice(0, 9),
                                );
                                setBankVerified(false);
                              }}
                              className={styles.inputMono}
                            />
                          </div>

                          <div className={styles.field}>
                            <div className={styles.fieldTop}>
                              <label
                                htmlFor="ach-account"
                                className={styles.overline}
                              >
                                Account #
                              </label>
                              <span
                                className={
                                  accountDigits.length >= 6
                                    ? styles.validOk
                                    : styles.validWarn
                                }
                              >
                                {accountDigits.length >= 6 ? "OK" : "Min 6"}
                              </span>
                            </div>
                            <input
                              id="ach-account"
                              type="text"
                              inputMode="numeric"
                              maxLength={17}
                              value={accountDigits}
                              onChange={(e) => {
                                setAchAccount(
                                  e.target.value.replace(/\D/g, "").slice(0, 17),
                                );
                                setBankVerified(false);
                              }}
                              className={styles.inputMono}
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {draftMethod === "wise" && (
                      <div className={styles.field}>
                        <div className={styles.fieldTop}>
                          <label
                            htmlFor="wise-email"
                            className={styles.overline}
                          >
                            {es ? "Correo de Wise / PayPal" : "Wise / PayPal email"}
                          </label>
                          <span
                            className={
                              emailValid ? styles.validOk : styles.validWarn
                            }
                          >
                            {emailValid
                              ? es
                                ? "Válido"
                                : "Valid"
                              : es
                                ? "Correo inválido"
                                : "Invalid"}
                          </span>
                        </div>
                        <input
                          id="wise-email"
                          type="email"
                          value={wiseEmail}
                          onChange={(e) => {
                            setWiseEmail(e.target.value);
                            setBankVerified(false);
                          }}
                          placeholder="name@email.com"
                          className={styles.input}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Live Tax Verification Status Banner */}
                    <div
                      className={[
                        styles.verifyBanner,
                        taxVerified
                          ? styles.verifyBannerOk
                          : styles.verifyBannerPending,
                      ].join(" ")}
                    >
                      <span className={styles.verifyIconWrap}>
                        {verifyingTax ? (
                          <Loader2 size={15} className={styles.spinner} />
                        ) : taxVerified ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                      </span>
                      <div className={styles.verifyCopy}>
                        <strong>
                          {verifyingTax
                            ? es
                              ? "Validando datos fiscales..."
                              : "Verifying tax ID..."
                            : taxVerified
                              ? es
                                ? "Perfil fiscal verificado"
                                : "Tax profile verified"
                              : es
                                ? "Pendiente de validación"
                                : "Verification needed"}
                        </strong>
                        <span>
                          {taxVerified
                            ? `${es ? taxLabels[draftTaxForm].es : taxLabels[draftTaxForm].en} · ${cleanTaxId}`
                            : es
                              ? "Valida tu identificador para emitir recibos automáticos."
                              : "Verify your tax ID to unlock automated statements."}
                        </span>
                      </div>
                      {!taxVerified && (
                        <button
                          type="button"
                          disabled={!taxFormatValid || verifyingTax}
                          onClick={handleVerifyTax}
                          className={styles.verifyMiniBtn}
                        >
                          {es ? "Verificar" : "Verify"}
                        </button>
                      )}
                    </div>

                    <div className={styles.methodGrid}>
                      {(["rfc", "w9", "w8ben"] as const).map((kind) => {
                        const active = draftTaxForm === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => {
                              setDraftTaxForm(kind);
                              setTaxVerified(kind === savedTaxForm);
                            }}
                            className={[
                              styles.methodOption,
                              active ? styles.methodOptionActive : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <div className={styles.methodText}>
                              <strong>
                                {es ? taxLabels[kind].es : taxLabels[kind].en}
                              </strong>
                              <span>
                                {kind === "rfc"
                                  ? es
                                    ? "Persona física o RESICO"
                                    : "Mexico individual / RESICO"
                                  : kind === "w9"
                                    ? es
                                      ? "Residentes en EE. UU."
                                      : "US residents & LLCs"
                                    : es
                                      ? "Creadores fuera de EE. UU."
                                      : "Creators outside US"}
                              </span>
                            </div>
                            <span
                              className={[
                                styles.radioRing,
                                active ? styles.radioRingOn : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {active && <Check size={11} strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="legal-name" className={styles.overline}>
                        {es ? "Nombre legal completo" : "Legal full name"}
                      </label>
                      <input
                        id="legal-name"
                        type="text"
                        value={legalName}
                        onChange={(e) => {
                          setLegalName(e.target.value);
                          setTaxVerified(false);
                        }}
                        className={styles.input}
                      />
                    </div>

                    <div className={styles.field}>
                      <div className={styles.fieldTop}>
                        <label
                          htmlFor="tax-id-input"
                          className={styles.overline}
                        >
                          {draftTaxForm === "rfc"
                            ? "RFC (12 o 13 caracteres)"
                            : draftTaxForm === "w9"
                              ? "SSN / EIN (9 digits)"
                              : es
                                ? "Identificador fiscal"
                                : "Tax ID"}
                        </label>
                        <span
                          className={
                            taxFormatValid ? styles.validOk : styles.validWarn
                          }
                        >
                          {taxFormatValid
                            ? es
                              ? "Formato OK"
                              : "Format OK"
                            : es
                              ? "Revisar formato"
                              : "Check format"}
                        </span>
                      </div>
                      <input
                        id="tax-id-input"
                        type="text"
                        value={taxId}
                        onChange={(e) => {
                          setTaxId(e.target.value.toUpperCase());
                          setTaxVerified(false);
                        }}
                        className={styles.inputMono}
                      />
                    </div>

                    {draftTaxForm === "rfc" && (
                      <div className={styles.field}>
                        <span className={styles.overline}>
                          {es ? "Régimen fiscal" : "Tax regime"}
                        </span>
                        <div className={styles.regimeRow}>
                          {(
                            [
                              { id: "resico", label: "RESICO" },
                              {
                                id: "plataformas",
                                label: es
                                  ? "Plataformas Digitales"
                                  : "Digital Platforms",
                              },
                              {
                                id: "actividad",
                                label: es
                                  ? "Act. Empresarial"
                                  : "Business Activity",
                              },
                            ] as const
                          ).map((reg) => (
                            <button
                              key={reg.id}
                              type="button"
                              onClick={() => {
                                setMxRegime(reg.id);
                                setTaxVerified(false);
                              }}
                              className={[
                                styles.regimeChip,
                                mxRegime === reg.id
                                  ? styles.regimeChipActive
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {reg.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className={styles.drawerFoot}>
                <button
                  type="submit"
                  disabled={
                    drawerTab === "bank"
                      ? !bankFormatValid || verifyingBank
                      : !taxFormatValid || verifyingTax
                  }
                  className={styles.drawerPrimaryBtn}
                >
                  {verifyingBank || verifyingTax ? (
                    <Loader2 size={15} className={styles.spinner} />
                  ) : (
                    <Check
                      size={15}
                      strokeWidth={2.6}
                      className={styles.limeAccent}
                    />
                  )}
                  <span>
                    {drawerTab === "bank"
                      ? verifyingBank
                        ? es
                          ? "Verificando y guardando..."
                          : "Verifying & saving..."
                        : bankVerified
                          ? es
                            ? "Guardar cuenta"
                            : "Save payout account"
                          : es
                            ? "Verificar y guardar cuenta"
                            : "Verify & save account"
                      : verifyingTax
                        ? es
                          ? "Verificando y guardando..."
                          : "Verifying & saving..."
                        : taxVerified
                          ? es
                            ? "Guardar perfil fiscal"
                            : "Save tax profile"
                          : es
                            ? "Verificar y guardar fiscal"
                            : "Verify & save tax profile"}
                  </span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
