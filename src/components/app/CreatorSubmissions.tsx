"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  FileVideo,
  Film,
  Play,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { CloseButton, SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./CreatorSubmissions.module.css";

type DeliverableStatus = "ready" | "needs_edit" | "submitted" | "approved";
type QueueFilter = "all" | "action" | "approved";

interface DeliverableCut {
  id: string;
  version: string;
  labelEn: string;
  labelEs: string;
  poster: string;
  videoUrl?: string;
  duration: string;
  uploadedAtEn: string;
  uploadedAtEs: string;
}

interface BrandNote {
  id: string;
  timestamp: string;
  textEn: string;
  textEs: string;
  resolved: boolean;
}

interface ComplianceItem {
  id: string;
  shortEn: string;
  shortEs: string;
  passed: boolean;
}

interface DeliverableAssignment {
  id: string;
  brand: string;
  brandInitials: string;
  brandTone: "violet" | "blue" | "slate";
  titleEn: string;
  titleEs: string;
  status: DeliverableStatus;
  payout: string;
  dueEn: string;
  dueEs: string;
  platforms: CreatorSocialId[];
  cuts: DeliverableCut[];
  notes: BrandNote[];
  checks: ComplianceItem[];
}

const INITIAL_DELIVERABLES: DeliverableAssignment[] = [
  {
    id: "del-orbit",
    brand: "Orbit Notes",
    brandInitials: "ON",
    brandTone: "violet",
    titleEn: "App Walkthrough · 3 Hooks",
    titleEs: "Demo de app · 3 hooks",
    status: "ready",
    payout: "$240",
    dueEn: "Due tomorrow",
    dueEs: "Mañana",
    platforms: ["tiktok", "instagram", "facebook"],
    cuts: [
      {
        id: "cut-orbit-v1",
        version: "V1",
        labelEn: "V1",
        labelEs: "V1",
        poster: "/demo/orbit-v1.jpg",
        videoUrl: "/demo/orbit-v1.mp4",
        duration: "0:09",
        uploadedAtEn: "Yesterday",
        uploadedAtEs: "Ayer",
      },
      {
        id: "cut-orbit-v2",
        version: "V2",
        labelEn: "V2 · Latest",
        labelEs: "V2 · Reciente",
        poster: "/demo/orbit-v2.jpg",
        videoUrl: "/demo/orbit-v2.mp4",
        duration: "0:09",
        uploadedAtEn: "Today · 11:15",
        uploadedAtEs: "Hoy · 11:15",
      },
    ],
    notes: [
      {
        id: "n-orbit-1",
        timestamp: "0:00",
        textEn: "Add visible #Ad tag on opening frame",
        textEs: "Agregar etiqueta #Ad visible al inicio",
        resolved: true,
      },
      {
        id: "n-orbit-2",
        timestamp: "0:07",
        textEn: "Close with 'Try Orbit Notes free' CTA",
        textEs: "Cerrar con CTA 'Prueba Orbit Notes gratis'",
        resolved: true,
      },
    ],
    checks: [
      { id: "ck-o1", shortEn: "#Ad tag", shortEs: "#Ad", passed: true },
      { id: "ck-o2", shortEn: "Closing CTA", shortEs: "CTA final", passed: true },
      { id: "ck-o3", shortEn: "9:16 HD", shortEs: "9:16 HD", passed: true },
      { id: "ck-o4", shortEn: "Clean audio", shortEs: "Audio limpio", passed: true },
    ],
  },
  {
    id: "del-kora",
    brand: "Kora Fit",
    brandInitials: "KF",
    brandTone: "blue",
    titleEn: "Recovery Reel #15",
    titleEs: "Reel de recuperación #15",
    status: "needs_edit",
    payout: "$500/mo",
    dueEn: "In 2 days",
    dueEs: "En 2 días",
    platforms: ["tiktok", "instagram", "youtube"],
    cuts: [
      {
        id: "cut-kora-v1",
        version: "V1",
        labelEn: "V1",
        labelEs: "V1",
        poster: "/creators/reel-fitness.jpg",
        videoUrl: "/demo/orbit-v1.mp4",
        duration: "0:28",
        uploadedAtEn: "Dec 24",
        uploadedAtEs: "24 dic",
      },
    ],
    notes: [
      {
        id: "n-kora-1",
        timestamp: "0:00",
        textEn: "Move #Ad higher so TikTok's bar doesn't cover it",
        textEs: "Subir #Ad para que la barra de TikTok no lo tape",
        resolved: false,
      },
      {
        id: "n-kora-2",
        timestamp: "0:02",
        textEn: "Trim 1s pause before the opening hook",
        textEs: "Recortar 1 s de pausa antes del hook inicial",
        resolved: false,
      },
    ],
    checks: [
      { id: "ck-k1", shortEn: "#Ad safe zone", shortEs: "Zona segura #Ad", passed: false },
      { id: "ck-k2", shortEn: "App shown", shortEs: "App visible", passed: true },
      { id: "ck-k3", shortEn: "9:16 HD", shortEs: "9:16 HD", passed: true },
      { id: "ck-k4", shortEn: "Clean audio", shortEs: "Audio limpio", passed: true },
    ],
  },
  {
    id: "del-parlate",
    brand: "Parlate",
    brandInitials: "PA",
    brandTone: "slate",
    titleEn: "Voice AI Notes Demo",
    titleEs: "Demo notas de voz IA",
    status: "approved",
    payout: "$330",
    dueEn: "Paid Dec 18",
    dueEs: "Pagado 18 dic",
    platforms: ["youtube", "tiktok", "instagram"],
    cuts: [
      {
        id: "cut-parlate-v1",
        version: "V1",
        labelEn: "Final V1",
        labelEs: "Final V1",
        poster: "/creators/reel-productivity.jpg",
        videoUrl: "/demo/orbit-v2.mp4",
        duration: "0:31",
        uploadedAtEn: "Dec 16",
        uploadedAtEs: "16 dic",
      },
    ],
    notes: [
      {
        id: "n-parlate-1",
        timestamp: "0:09",
        textEn: "Clean transition showing the AI summary. Approved!",
        textEs: "Excelente transición del resumen con IA. ¡Aprobado!",
        resolved: true,
      },
    ],
    checks: [
      { id: "ck-p1", shortEn: "#Ad tag", shortEs: "#Ad", passed: true },
      { id: "ck-p2", shortEn: "Trial CTA", shortEs: "CTA prueba", passed: true },
      { id: "ck-p3", shortEn: "9:16 HD", shortEs: "9:16 HD", passed: true },
      { id: "ck-p4", shortEn: "Clean audio", shortEs: "Audio limpio", passed: true },
    ],
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorSubmissions() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [items, setItems] = useState<DeliverableAssignment[]>(
    INITIAL_DELIVERABLES,
  );
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [selectedId, setSelectedId] = useState<string>(
    INITIAL_DELIVERABLES[0].id,
  );
  const [selectedCutMap, setSelectedCutMap] = useState<Record<string, string>>(
    {},
  );
  const [playingCutId, setPlayingCutId] = useState<string | null>(null);
  const [submissionNote, setSubmissionNote] = useState("");

  // Smooth Animated Upload Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadClosing, setUploadClosing] = useState(false);
  const [uploadTargetId, setUploadTargetId] = useState<string>(
    INITIAL_DELIVERABLES[1].id,
  );
  const [uploadFileName, setUploadFileName] = useState<string>("");
  const [uploadStage, setUploadStage] = useState<
    "idle" | "uploading" | "checking"
  >("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextCutIdRef = useRef(1);

  function closeUploadModal() {
    if (!uploadOpen || uploadClosing || uploadStage !== "idle") return;
    setUploadClosing(true);
    window.setTimeout(() => {
      setUploadOpen(false);
      setUploadClosing(false);
    }, 180);
  }

  function openUploadModal(targetId?: string) {
    setUploadClosing(false);
    setUploadStage("idle");
    setUploadTargetId(targetId ?? selectedId);
    setUploadFileName("");
    setUploadOpen(true);
  }

  useEffect(() => {
    if (!uploadOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && uploadStage === "idle") {
        setUploadClosing(true);
        window.setTimeout(() => {
          setUploadOpen(false);
          setUploadClosing(false);
        }, 180);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [uploadOpen, uploadStage]);

  const activeProfile =
    profile.creatorProfiles.find(
      (p) => p.id === profile.activeCreatorProfileId,
    ) ?? profile.creatorProfiles[0];
  const displayHandle =
    activeProfile?.handle.replace(/^@/, "") || profile.creatorHandle;

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (queueFilter === "action") {
        return item.status === "ready" || item.status === "needs_edit";
      }
      if (queueFilter === "approved") {
        return item.status === "approved" || item.status === "submitted";
      }
      return true;
    });
  }, [items, queueFilter]);

  const activeItem = items.find((i) => i.id === selectedId) ?? items[0];
  const latestCut = activeItem.cuts[activeItem.cuts.length - 1];
  const activeCutId = selectedCutMap[activeItem.id] ?? latestCut.id;
  const activeCut =
    activeItem.cuts.find((c) => c.id === activeCutId) ?? latestCut;

  const actionCount = items.filter(
    (i) => i.status === "ready" || i.status === "needs_edit",
  ).length;
  const doneCount = items.filter(
    (i) => i.status === "approved" || i.status === "submitted",
  ).length;

  function selectDeliverable(id: string) {
    setSelectedId(id);
    setPlayingCutId(null);
    setSubmissionNote("");
  }

  function toggleNoteResolved(noteId: string) {
    if (activeItem.status === "approved" || activeItem.status === "submitted") {
      return;
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;
        const nextNotes = item.notes.map((n) =>
          n.id === noteId ? { ...n, resolved: !n.resolved } : n,
        );
        const allResolved = nextNotes.every((n) => n.resolved);
        const nextChecks = item.checks.map((ck) =>
          allResolved ? { ...ck, passed: true } : ck,
        );
        return {
          ...item,
          notes: nextNotes,
          checks: nextChecks,
          status: allResolved ? "ready" : "needs_edit",
        };
      }),
    );
  }

  function handleSubmitToBrand(e: FormEvent) {
    e.preventDefault();
    if (activeItem.status === "submitted" || activeItem.status === "approved") {
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === activeItem.id ? { ...item, status: "submitted" } : item,
      ),
    );
    setSubmissionNote("");
    toast.success(
      es
        ? `${latestCut.version} enviada a ${activeItem.brand}`
        : `${latestCut.version} sent to ${activeItem.brand}`,
    );
  }

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) setUploadFileName(file.name);
  }

  function handleConfirmUpload(e: FormEvent) {
    e.preventDefault();
    const target = items.find((i) => i.id === uploadTargetId) ?? items[0];
    const nextVersionNum = target.cuts.length + 1;

    setUploadStage("uploading");
    window.setTimeout(() => {
      setUploadStage("checking");
      window.setTimeout(() => {
        const cutSeq = nextCutIdRef.current++;
        const newCut: DeliverableCut = {
          id: `cut-new-${cutSeq}`,
          version: `V${nextVersionNum}`,
          labelEn: `V${nextVersionNum} · Latest`,
          labelEs: `V${nextVersionNum} · Reciente`,
          poster:
            target.id === "del-kora"
              ? "/creators/reel-fitness.jpg"
              : "/demo/orbit-v2.jpg",
          videoUrl: "/demo/orbit-v2.mp4",
          duration: target.cuts[0]?.duration ?? "0:15",
          uploadedAtEn: "Just now",
          uploadedAtEs: "Ahora",
        };

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== target.id) return item;
            const prevLatest = item.cuts[item.cuts.length - 1];
            const cleanPrev = prevLatest
              ? { ...prevLatest, labelEn: prevLatest.version, labelEs: prevLatest.version }
              : null;
            return {
              ...item,
              status: "ready",
              cuts: cleanPrev ? [cleanPrev, newCut] : [newCut],
              notes: item.notes.map((n) => ({ ...n, resolved: true })),
              checks: item.checks.map((ck) => ({ ...ck, passed: true })),
            };
          }),
        );

        setSelectedId(target.id);
        setSelectedCutMap((prev) => ({ ...prev, [target.id]: newCut.id }));
        setPlayingCutId(null);
        setUploadStage("idle");
        setUploadClosing(true);
        window.setTimeout(() => {
          setUploadOpen(false);
          setUploadClosing(false);
        }, 160);

        toast.success(
          es
            ? `V${nextVersionNum} subida y lista para enviar`
            : `V${nextVersionNum} uploaded and ready to send`,
        );
      }, 600);
    }, 550);
  }

  function statusMeta(status: DeliverableStatus) {
    switch (status) {
      case "ready":
        return {
          label: es ? "Lista para enviar" : "Ready to send",
          tone: styles.statusReady,
        };
      case "needs_edit":
        return {
          label: es ? "1 ajuste" : "Edit needed",
          tone: styles.statusEdit,
        };
      case "submitted":
        return {
          label: es ? "Enviada" : "Sent to brand",
          tone: styles.statusSubmitted,
        };
      case "approved":
        return {
          label: es ? "Aprobada" : "Approved",
          tone: styles.statusApproved,
        };
    }
  }

  const passedChecks = activeItem.checks.filter((c) => c.passed).length;
  const totalChecks = activeItem.checks.length;
  const activeStatus = statusMeta(activeItem.status);
  const uploadTarget = items.find((i) => i.id === uploadTargetId) ?? items[0];
  const isPlaying = playingCutId === activeCut.id;

  return (
    <div className={styles.page}>
      {/* Minimal, Self-Explanatory Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? "Entregas" : "Campaign Videos"}</h1>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{displayHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {es
                ? "Sube borradores y envía tus cortes finales a las marcas"
                : "Upload drafts and send final cuts to brands"}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openUploadModal(activeItem.id)}
          className={styles.primaryBtn}
        >
          <UploadCloud size={15} className={styles.limeAccent} />
          <span>{es ? "Subir video" : "Upload video"}</span>
        </button>
      </header>

      {/* Clean 2-Column Workspace (Fits Above The Fold!) */}
      <div className={styles.workspaceGrid}>
        {/* Left Queue */}
        <aside className={styles.queueCard} aria-label="Campaign videos list">
          <div className={styles.queueHead}>
            <SegmentedControl
              label={es ? "Filtrar entregas" : "Filter campaign videos"}
              variant="studio"
              size="sm"
              fullWidth
              role="tablist"
              value={queueFilter}
              onChange={setQueueFilter}
              options={[
                {
                  value: "all" as const,
                  label: es ? "Todos" : "All",
                  count: items.length,
                },
                {
                  value: "action" as const,
                  label: es ? "Pendientes" : "Pending",
                  count: actionCount,
                },
                {
                  value: "approved" as const,
                  label: es ? "Enviados" : "Sent",
                  count: doneCount,
                },
              ]}
            />
          </div>

          <div className={styles.queueList}>
            {filteredItems.map((item) => {
              const selected = item.id === activeItem.id;
              const st = statusMeta(item.status);
              const thumbCut = item.cuts[item.cuts.length - 1];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectDeliverable(item.id)}
                  className={[
                    styles.queueItem,
                    selected ? styles.queueItemActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.queueThumbWrap}>
                    <Image
                      src={thumbCut.poster}
                      alt={item.brand}
                      width={44}
                      height={56}
                      className={styles.queueThumb}
                    />
                    <span className={styles.queueVersionTag}>
                      {thumbCut.version}
                    </span>
                  </div>

                  <div className={styles.queueCopy}>
                    <div className={styles.queueBrandRow}>
                      <strong>{item.brand}</strong>
                      <span className={`${styles.statusPill} ${st.tone}`}>
                        {st.label}
                      </span>
                    </div>
                    <span className={styles.queueTitle}>
                      {es ? item.titleEs : item.titleEn}
                    </span>
                    <span className={styles.queueMeta}>
                      {item.payout} · {es ? item.dueEs : item.dueEn}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Stage: Focused Video Left + Feedback & Send Right */}
        <section
          className={styles.stageCard}
          aria-label={es ? "Revisión del video" : "Video review"}
        >
          {/* Concise Top Bar */}
          <div className={styles.stageHeader}>
            <div className={styles.stageBrandLead}>
              <span
                className={[
                  styles.brandAvatar,
                  styles[`tone_${activeItem.brandTone}`],
                ].join(" ")}
              >
                {activeItem.brandInitials}
              </span>
              <div>
                <div className={styles.stageTitleRow}>
                  <h2>
                    {activeItem.brand} ·{" "}
                    {es ? activeItem.titleEs : activeItem.titleEn}
                  </h2>
                  <span className={`${styles.statusPill} ${activeStatus.tone}`}>
                    {activeStatus.label}
                  </span>
                </div>
                <div className={styles.stageMetaRow}>
                  <strong>{activeItem.payout}</strong>
                  <span className={styles.metaDot}>·</span>
                  <span>{es ? activeItem.dueEs : activeItem.dueEn}</span>
                  <span className={styles.metaDot}>·</span>
                  <span className={styles.platformInline}>
                    {activeItem.platforms.map((p) => (
                      <PlatformMark key={p} platform={p} size={13} />
                    ))}
                  </span>
                </div>
              </div>
            </div>

            {activeItem.status !== "approved" && (
              <button
                type="button"
                onClick={() => openUploadModal(activeItem.id)}
                className={styles.uploadSmallBtn}
              >
                <UploadCloud size={14} />
                <span>
                  {es
                    ? `Subir V${activeItem.cuts.length + 1}`
                    : `Upload V${activeItem.cuts.length + 1}`}
                </span>
              </button>
            )}
          </div>

          {/* Focused 2-Column Review Body (Everything Visible Without Scrolling!) */}
          <div className={styles.stageBody}>
            {/* Left: Single Clean 9:16 Video Player + Version Switcher */}
            <div className={styles.videoCol}>
              {activeItem.cuts.length > 1 && (
                <SegmentedControl
                  label={es ? "Versión del video" : "Video version"}
                  variant="studio"
                  size="sm"
                  fullWidth
                  value={activeCut.id}
                  onChange={(nextId) => {
                    setSelectedCutMap((prev) => ({
                      ...prev,
                      [activeItem.id]: nextId,
                    }));
                    setPlayingCutId(null);
                  }}
                  options={activeItem.cuts
                    .slice()
                    .reverse()
                    .map((cut) => ({
                      value: cut.id,
                      label: es ? cut.labelEs : cut.labelEn,
                    }))}
                />
              )}

              <div className={styles.videoViewport}>
                {isPlaying && activeCut.videoUrl ? (
                  <>
                    <video
                      className={styles.videoPlayer}
                      src={activeCut.videoUrl}
                      poster={activeCut.poster}
                      controls
                      autoPlay
                      playsInline
                      onEnded={() => setPlayingCutId(null)}
                    />
                    <button
                      type="button"
                      onClick={() => setPlayingCutId(null)}
                      className={styles.closePlayerBtn}
                      aria-label={es ? "Cerrar" : "Close player"}
                    >
                      <X size={13} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlayingCutId(activeCut.id)}
                    className={styles.posterTrigger}
                    aria-label={
                      es
                        ? `Reproducir ${activeCut.version}`
                        : `Play ${activeCut.version}`
                    }
                  >
                    <Image
                      src={activeCut.poster}
                      alt={activeItem.brand}
                      fill
                      sizes="270px"
                      className={styles.posterImg}
                    />
                    <span className={styles.posterGradient} />
                    <span className={styles.playPill}>
                      <Play size={14} fill="currentColor" />
                      <span>
                        {es ? "Reproducir" : "Play"} · {activeCut.duration}
                      </span>
                    </span>
                  </button>
                )}
              </div>

              <span className={styles.videoFoot}>
                {activeCut.version} ·{" "}
                {es ? activeCut.uploadedAtEs : activeCut.uploadedAtEn}
              </span>
            </div>

            {/* Right: Crisp Brand Feedback + Compact Check Pills + Direct Send CTA */}
            <div className={styles.detailsCol}>
              {/* Brand Notes */}
              <div className={styles.block}>
                <div className={styles.blockHead}>
                  <span className={styles.overline}>
                    {es ? "Comentarios de la marca" : "Brand notes"}
                  </span>
                  <span className={styles.countMeta}>
                    {activeItem.notes.filter((n) => n.resolved).length}/
                    {activeItem.notes.length}
                  </span>
                </div>

                <div className={styles.notesList}>
                  {activeItem.notes.map((note) => {
                    const canToggle =
                      activeItem.status === "needs_edit" ||
                      activeItem.status === "ready";
                    return (
                      <button
                        key={note.id}
                        type="button"
                        disabled={!canToggle}
                        onClick={() => toggleNoteResolved(note.id)}
                        className={[
                          styles.noteRow,
                          note.resolved ? styles.noteRowDone : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.timeBadge}>
                          <Clock3 size={11} />
                          <span>{note.timestamp}</span>
                        </span>
                        <span className={styles.noteText}>
                          {es ? note.textEs : note.textEn}
                        </span>
                        <span
                          className={[
                            styles.noteCheck,
                            note.resolved ? styles.noteCheckDone : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <Check size={12} strokeWidth={2.8} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact 1-Row Check Pills */}
              <div className={styles.block}>
                <div className={styles.blockHead}>
                  <span className={styles.overline}>
                    {es ? "Validación automática" : "Quick check"}
                  </span>
                  <span className={styles.countMeta}>
                    {passedChecks}/{totalChecks}
                  </span>
                </div>

                <div className={styles.checkPills}>
                  {activeItem.checks.map((ck) => (
                    <span
                      key={ck.id}
                      className={[
                        styles.checkPill,
                        ck.passed ? styles.checkPillPass : styles.checkPillWarn,
                      ].join(" ")}
                    >
                      {ck.passed ? (
                        <Check size={11} strokeWidth={3} />
                      ) : (
                        <AlertCircle size={11} />
                      )}
                      <span>{es ? ck.shortEs : ck.shortEn}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Direct Action Area */}
              <div className={styles.actionArea}>
                {activeItem.status === "submitted" ? (
                  <div className={styles.statusBanner}>
                    <CheckCircle2 size={18} />
                    <div>
                      <strong>
                        {es
                          ? `${latestCut.version} enviada a ${activeItem.brand}`
                          : `${latestCut.version} sent to ${activeItem.brand}`}
                      </strong>
                      <span>
                        {es
                          ? "Te avisaremos en cuanto aprueben tu video."
                          : "We will notify you as soon as the brand approves."}
                      </span>
                    </div>
                  </div>
                ) : activeItem.status === "approved" ? (
                  <div className={styles.approvedBox}>
                    <div className={styles.approvedCopy}>
                      <CheckCircle2 size={18} />
                      <div>
                        <strong>
                          {es ? "Video aprobado y pagado" : "Approved & paid"}
                        </strong>
                        <span>
                          {es
                            ? `${activeItem.payout} liberados sin comisión.`
                            : `${activeItem.payout} paid with 0% creator fee.`}
                        </span>
                      </div>
                    </div>
                    <Link
                      href="/app/creator/earnings"
                      className={styles.payoutLink}
                    >
                      <span>{es ? "Ver pago" : "View payout"}</span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitToBrand}
                    className={styles.submitForm}
                  >
                    <input
                      type="text"
                      value={submissionNote}
                      onChange={(e) => setSubmissionNote(e.target.value)}
                      placeholder={
                        es
                          ? "Mensaje breve para la marca (opcional)..."
                          : "Short note for the brand (optional)..."
                      }
                      className={styles.noteInput}
                    />
                    <button
                      type="submit"
                      className={styles.submitCtaBtn}
                      disabled={passedChecks < totalChecks}
                    >
                      <span>
                        {passedChecks < totalChecks
                          ? es
                            ? "Marca el ajuste como listo o sube V2"
                            : "Mark edit fixed or upload V2"
                          : es
                            ? `Enviar ${latestCut.version} a ${activeItem.brand}`
                            : `Send ${latestCut.version} to ${activeItem.brand}`}
                      </span>
                      <ArrowRight size={15} className={styles.limeAccent} />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Smooth Animated Upload Modal */}
      {uploadOpen && (
        <div
          className={[
            styles.modalBackdrop,
            uploadClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-cut-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeUploadModal();
          }}
        >
          <div
            className={[
              styles.modalPanel,
              uploadClosing ? styles.modalPanelOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.modalHead}>
              <h2 id="upload-cut-title">
                {es ? "Subir video de campaña" : "Upload campaign video"}
              </h2>
              <CloseButton
                onClick={closeUploadModal}
                disabled={uploadStage !== "idle"}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <form onSubmit={handleConfirmUpload} className={styles.modalBody}>
              <div className={styles.modalField}>
                <span className={styles.overline}>
                  {es ? "Campaña" : "Campaign"}
                </span>
                <div className={styles.campaignGrid}>
                  {items
                    .filter((i) => i.status !== "approved")
                    .map((camp) => {
                      const chosen = camp.id === uploadTargetId;
                      return (
                        <button
                          key={camp.id}
                          type="button"
                          onClick={() => setUploadTargetId(camp.id)}
                          className={[
                            styles.campaignOption,
                            chosen ? styles.campaignOptionActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <span
                            className={[
                              styles.brandAvatarMini,
                              styles[`tone_${camp.brandTone}`],
                            ].join(" ")}
                          >
                            {camp.brandInitials}
                          </span>
                          <div className={styles.campaignOptionCopy}>
                            <strong>{camp.brand}</strong>
                            <span>V{camp.cuts.length + 1}</span>
                          </div>
                          {chosen && (
                            <Check
                              size={14}
                              strokeWidth={2.8}
                              className={styles.campaignCheck}
                            />
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className={styles.modalField}>
                <span className={styles.overline}>
                  {es ? "Archivo MP4 / MOV (9:16)" : "MP4 / MOV video (9:16)"}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/quicktime"
                  onChange={handleFilePicked}
                  className={styles.hiddenInput}
                />
                <div className={styles.dropzone}>
                  <span className={styles.dropzoneIcon}>
                    {uploadFileName ? (
                      <FileVideo size={20} />
                    ) : (
                      <Film size={20} />
                    )}
                  </span>
                  <strong>
                    {uploadFileName
                      ? uploadFileName
                      : es
                        ? "Elige tu video vertical HD"
                        : "Pick your vertical HD video"}
                  </strong>
                  <div className={styles.dropzoneActions}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={styles.dropzoneBtn}
                    >
                      {es ? "Elegir archivo" : "Browse"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setUploadFileName(
                          `${uploadTarget.brand.toLowerCase().replace(/\s+/g, "-")}-v${uploadTarget.cuts.length + 1}.mp4`,
                        )
                      }
                      className={styles.dropzoneQuickBtn}
                    >
                      <Sparkles size={12} />
                      <span>{es ? "Usar clip demo" : "Use demo clip"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {uploadStage !== "idle" && (
                <div className={styles.progressBanner}>
                  <Sparkles size={15} className={styles.spinPulse} />
                  <span>
                    {uploadStage === "uploading"
                      ? es
                        ? "Subiendo video..."
                        : "Uploading video..."
                      : es
                        ? "Verificando requisitos de la marca..."
                        : "Checking brand guidelines..."}
                  </span>
                </div>
              )}

              <div className={styles.modalFoot}>
                <button
                  type="button"
                  onClick={closeUploadModal}
                  disabled={uploadStage !== "idle"}
                  className={styles.modalCancelBtn}
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={uploadStage !== "idle"}
                  className={styles.modalSubmitBtn}
                >
                  <UploadCloud size={15} className={styles.limeAccent} />
                  <span>
                    {uploadStage !== "idle"
                      ? es
                        ? "Subiendo..."
                        : "Uploading..."
                      : es
                        ? `Subir V${uploadTarget.cuts.length + 1}`
                        : `Upload V${uploadTarget.cuts.length + 1}`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
