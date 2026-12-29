"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Megaphone, Play, Plus, Search, Send, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import demoCreators from "@/lib/demo-creators.json";
import { ACCEPTED_INVITES, DEMO_CAMPAIGNS, tx, updateBrandDemo } from "@/lib/brand-demo";
import { useSavedCampaigns } from "@/lib/use-saved-campaigns";
import { CREATOR_BENCH, type BenchCreator } from "@/lib/creator-bench";
import type { CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { SegmentedControl } from "@/components/ui";
import { TierBadge } from "@/components/UiBadges";
import { useBrandDemo } from "@/lib/use-brand-demo";
import { ClipViewer, CreatorAvatar } from "./ClipViewer";
import { Dialog, PageHeader } from "./brand/bits";
import hub from "./brand/hub.module.css";
import styles from "./BrandCreators.module.css";

type Tab = "discover" | "roster";
type Status =
  | { kind: "hired"; campaignId: string }
  | { kind: "accepted"; briefSent: boolean }
  | { kind: "invited"; campaignId: string }
  | { kind: "shortlisted" }
  | { kind: "none" };
type CampaignOption = { id: string; title: string; tier: CreatorTier; running: boolean };
type TierFilter = "all" | CreatorTier;

// Catalog creators have a public Media Kit, a tagline and Canvas pricing.
const CATALOG = new Map(demoCreators.map((c) => [c.handle, c]));

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function BrandCreators() {
  const [locale] = useLocale();
  const es = locale === "es";
  const profile = useWorkspaceProfile();
  const shortlist = profile.invitedCreators;
  const demo = useBrandDemo();
  const saved = useSavedCampaigns();
  const [tab, setTab] = useState<Tab>("discover");
  const [inviting, setInviting] = useState<BenchCreator | null>(null);

  // A creator joins a brand only through a campaign: running sample campaigns
  // plus any campaign launched from the builder.
  const campaigns: CampaignOption[] = [
    ...DEMO_CAMPAIGNS.map((c) => ({ id: c.id, title: tx(c.title, es), tier: c.tier, running: true })),
    ...(saved.state.status === "ready" ? saved.state.data : []).map((c) => ({
      id: c.id,
      title: c.title,
      tier: c.tier as CreatorTier,
      running: false,
    })),
  ];
  const campaignTitle = (id: string) => campaigns.find((c) => c.id === id)?.title ?? "";

  // Where each creator stands with this brand: on a campaign, accepted an
  // invite, invited to a campaign, shortlisted in onboarding, or not contacted.
  const statusOf = (handle: string): Status => {
    const hired = DEMO_CAMPAIGNS.find((c) => c.creators.includes(handle));
    if (hired) return { kind: "hired", campaignId: hired.id };
    if (ACCEPTED_INVITES.some((i) => i.creator === handle)) {
      return { kind: "accepted", briefSent: demo.briefsSent.includes(handle) };
    }
    const invite = demo.invites[handle];
    if (invite && campaigns.some((c) => c.id === invite)) return { kind: "invited", campaignId: invite };
    return shortlist.includes(handle) ? { kind: "shortlisted" } : { kind: "none" };
  };
  const onCampaign = (handle: string) => {
    const kind = statusOf(handle).kind;
    return kind === "hired" || kind === "accepted" || kind === "invited";
  };
  const counts = {
    hired: CREATOR_BENCH.filter((c) => statusOf(c.handle).kind === "hired").length,
    accepted: CREATOR_BENCH.filter((c) => statusOf(c.handle).kind === "accepted").length,
    invited: CREATOR_BENCH.filter((c) => statusOf(c.handle).kind === "invited").length,
  };
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<TierFilter>("all");
  const [viewer, setViewer] = useState<{ handle: string; clip: number } | null>(null);

  const rosterCount = CREATOR_BENCH.filter((c) => onCampaign(c.handle)).length;
  const q = query.trim().toLowerCase();
  const visible = CREATOR_BENCH.filter((c) => {
    if (tab === "roster" && !onCampaign(c.handle)) return false;
    if (tier !== "all" && c.tier !== tier) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.location.toLowerCase().includes(q) ||
      c.niches.some((n) => n.toLowerCase().includes(q))
    );
  });

  const viewerCreator = viewer
    ? CREATOR_BENCH.find((c) => c.handle === viewer.handle) ?? null
    : null;

  function invite(creator: BenchCreator, campaignId: string) {
    updateBrandDemo((s) => ({ invites: { ...s.invites, [creator.handle]: campaignId } }));
    setInviting(null);
    toast.success(
      es
        ? `Invitaste a ${creator.name} a ${campaignTitle(campaignId)}. Tiene 48 h para aceptar.`
        : `${creator.name} is invited to ${campaignTitle(campaignId)}. They have 48 h to accept.`,
    );
  }

  function cancelInvite(handle: string) {
    const name = CREATOR_BENCH.find((c) => c.handle === handle)?.name ?? handle;
    updateBrandDemo((s) => {
      const next = { ...s.invites };
      delete next[handle];
      return { invites: next };
    });
    toast(es ? `Invitación a ${name} cancelada` : `Invite to ${name} canceled`);
  }

  function startInvite(creator: BenchCreator) {
    setViewer(null);
    setInviting(creator);
  }

  function sendBrief(handle: string) {
    const name = CREATOR_BENCH.find((c) => c.handle === handle)?.name ?? handle;
    updateBrandDemo((s) => ({ briefsSent: [...s.briefsSent, handle] }));
    toast.success(es ? `Brief enviado a ${name}` : `Brief sent to ${name}`);
  }

  useEffect(() => {
    if (!viewerCreator) return;
    const count = viewerCreator.clips.length;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setViewer(null);
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const step = event.key === "ArrowRight" ? 1 : -1;
        setViewer((v) => (v ? { ...v, clip: (v.clip + step + count) % count } : v));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerCreator]);

  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? "Creadores" : "Creators"}
        meta={[
          es ? `${CREATOR_BENCH.length} verificados` : `${CREATOR_BENCH.length} vetted`,
          es ? `${counts.hired} contratados` : `${counts.hired} hired`,
          es ? `${counts.accepted} aceptó` : `${counts.accepted} accepted`,
          es ? `${counts.invited} invitados` : `${counts.invited} invited`,
          es ? "Se invita a través de una campaña" : "Invites go through a campaign",
        ]}
        actions={
          <>
            <Link href="/creators" className={hub.ghostBtn}>
              <span>{es ? "Catálogo público" : "Public catalog"}</span>
              <ArrowUpRight size={15} />
            </Link>
            <Link href="/app/brand/campaigns/new" className={hub.primaryBtn}>
              <Plus size={16} strokeWidth={2.4} className={hub.limeAccent} />
              <span>{es ? "Nueva campaña" : "New campaign"}</span>
            </Link>
          </>
        }
      />

      <div className={styles.toolbar}>
        <SegmentedControl
          label={es ? "Vista" : "View"}
          variant="studio"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: "discover" as const, label: `${es ? "Descubrir" : "Discover"} ${CREATOR_BENCH.length}` },
            { value: "roster" as const, label: `${es ? "En mis campañas" : "On my campaigns"} ${rosterCount}` },
          ]}
        />
        <label className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            id="creator-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={es ? "Buscar por nombre, nicho o ciudad" : "Search by name, niche, or city"}
            aria-label={es ? "Buscar creadores" : "Search creators"}
          />
        </label>
        <SegmentedControl
          label={es ? "Nivel" : "Tier"}
          variant="studio"
          size="sm"
          value={tier}
          onChange={setTier}
          options={[
            { value: "all" as const, label: es ? "Todos" : "All" },
            { value: "bronze" as const, label: "Bronze" },
            { value: "silver" as const, label: "Silver" },
            { value: "gold" as const, label: "Gold" },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <section className={styles.empty}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <Users size={22} />
          </span>
          <strong>
            {tab === "roster" && rosterCount === 0
              ? es ? "Aún no hay creadores en tus campañas" : "No creators on your campaigns yet"
              : es ? "Ningún creador coincide" : "No creators match"}
          </strong>
          <p>
            {tab === "roster" && rosterCount === 0
              ? es
                ? "Invita creadores a una campaña desde Descubrir y aparecerán aquí."
                : "Invite creators to a campaign from Discover and they will show up here."
              : es
                ? "Prueba con otro nombre, nicho o nivel."
                : "Try another name, niche, or tier."}
          </p>
          {tab === "roster" && rosterCount === 0 && (
            <button type="button" className={styles.emptyBtn} onClick={() => setTab("discover")}>
              {es ? "Ir a Descubrir" : "Go to Discover"}
            </button>
          )}
        </section>
      ) : (
        <div className={styles.grid}>
          {visible.map((creator) => (
            <CreatorCard
              key={creator.handle}
              creator={creator}
              es={es}
              status={statusOf(creator.handle)}
              campaignTitle={campaignTitle}
              onInvite={() => startInvite(creator)}
              onCancelInvite={() => cancelInvite(creator.handle)}
              onSendBrief={() => sendBrief(creator.handle)}
              onOpenClip={(clip) => setViewer({ handle: creator.handle, clip })}
            />
          ))}
        </div>
      )}

      <p className={styles.sampleNote}>
        {es ? "Creadores, clips y cifras de ejemplo." : "Sample creators, clips, and numbers."}
      </p>

      {viewerCreator &&
        viewer &&
        createPortal(
          <ClipViewer
            creator={viewerCreator}
            clipIndex={viewer.clip}
            es={es}
            invited={onCampaign(viewerCreator.handle)}
            onClose={() => setViewer(null)}
            onSelect={(clip) => setViewer({ handle: viewerCreator.handle, clip })}
            onInvite={() => startInvite(viewerCreator)}
          />,
          document.body,
        )}

      {inviting && (
        <InviteDialog
          creator={inviting}
          campaigns={campaigns}
          es={es}
          onClose={() => setInviting(null)}
          onInvite={(id) => invite(inviting, id)}
        />
      )}
    </div>
  );
}

function CreatorCard({
  creator,
  es,
  status,
  campaignTitle,
  onInvite,
  onCancelInvite,
  onSendBrief,
  onOpenClip,
}: {
  creator: BenchCreator;
  es: boolean;
  status: Status;
  campaignTitle: (id: string) => string;
  onInvite: () => void;
  onCancelInvite: () => void;
  onSendBrief: () => void;
  onOpenClip: (clip: number) => void;
}) {
  const catalog = CATALOG.get(creator.handle);
  const onCampaign = status.kind === "hired" || status.kind === "accepted" || status.kind === "invited";
  const campaign = status.kind === "hired" ? DEMO_CAMPAIGNS.find((c) => c.id === status.campaignId) : null;
  return (
    <article className={[styles.card, onCampaign ? styles.cardInvited : ""].filter(Boolean).join(" ")}>
      <div className={styles.head}>
        <CreatorAvatar creator={creator} size={52} className={styles.avatar} />
        <div className={styles.identity}>
          <div className={styles.nameRow}>
            <strong>{creator.name}</strong>
            <TierBadge tier={creator.tier as CreatorTier} />
            {status.kind !== "none" && (
              <span
                className={`${hub.chip} ${
                  status.kind === "hired" ? hub.chip_approved : status.kind === "accepted" ? hub.chip_scheduled : hub.chip_planned
                }`}
              >
                {status.kind === "hired"
                  ? es ? "Contratado" : "Hired"
                  : status.kind === "accepted"
                    ? es ? "Aceptó" : "Accepted"
                    : status.kind === "invited"
                      ? es ? "Invitado" : "Invited"
                      : es ? "En tu lista" : "Shortlisted"}
              </span>
            )}
          </div>
          <span>
            @{creator.handle} · {creator.location}
          </span>
        </div>
        <div className={styles.price}>
          <strong>${creator.rateUsd}</strong>
          <span>{es ? "por video" : "per video"}</span>
        </div>
      </div>

      {catalog && <p className={styles.tagline}>{catalog.tagline}</p>}

      <dl className={styles.stats}>
        <div>
          <dt>{es ? "Vistas medias" : "Median views"}</dt>
          <dd>{creator.viewsLabel}</dd>
        </div>
        <div>
          <dt>{es ? "A tiempo" : "On-time"}</dt>
          <dd>{creator.onTime}</dd>
        </div>
        <div>
          <dt>{es ? "Aprobado" : "Approved"}</dt>
          <dd>{creator.approvedPct}</dd>
        </div>
        <div>
          <dt>{es ? "Trabajos" : "Jobs"}</dt>
          <dd>{creator.jobs}</dd>
        </div>
      </dl>

      <div className={styles.clips}>
        {creator.clips.map((clip, idx) => (
          <button
            key={`${clip.brand}-${idx}`}
            type="button"
            className={styles.clip}
            onClick={() => onOpenClip(idx)}
            aria-label={
              es
                ? `Ver clip de ${clip.brand}, ${clip.views} vistas`
                : `Watch ${clip.brand} clip, ${clip.views} views`
            }
          >
            <Image src={clip.image} alt="" fill sizes="160px" className={styles.clipImg} />
            <span className={styles.clipPlay} aria-hidden="true">
              <Play size={13} fill="currentColor" />
            </span>
            <span className={styles.clipCaption}>
              <strong>{clip.views}</strong>
              <span>{clip.brand}</span>
            </span>
          </button>
        ))}
      </div>

      <div className={styles.foot}>
        <div className={styles.niches}>
          {creator.niches.slice(0, 3).map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <div className={styles.actions}>
          {catalog && (
            <Link href={`/creator/${creator.handle}`} className={styles.kitLink}>
              <span>Media Kit</span>
              <ArrowUpRight size={13} />
            </Link>
          )}
          {status.kind === "hired" && campaign ? (
            <Link href={`/app/brand/campaigns/${campaign.id}`} className={styles.invitedBtn}>
              <span>{tx(campaign.title, es)}</span>
              <ArrowRight size={13} />
            </Link>
          ) : status.kind === "accepted" ? (
            status.briefSent ? (
              <span className={styles.invitedBtn}>{es ? "Brief enviado" : "Brief sent"}</span>
            ) : (
              <button type="button" onClick={onSendBrief} className={styles.inviteBtn}>
                <Send size={14} />
                <span>{es ? "Enviar brief" : "Send brief"}</span>
              </button>
            )
          ) : status.kind === "invited" ? (
            <button
              type="button"
              onClick={onCancelInvite}
              className={styles.invitedBtn}
              aria-label={es ? `Cancelar invitación a ${creator.name}` : `Cancel invite to ${creator.name}`}
              title={es ? "Cancelar invitación" : "Cancel invite"}
            >
              <span className={styles.invitedTo}>{campaignTitle(status.campaignId)}</span>
              <X size={13} />
            </button>
          ) : (
            <button type="button" onClick={onInvite} className={styles.inviteBtn}>
              <UserPlus size={14} />
              <span>{es ? "Invitar a campaña" : "Invite to campaign"}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

// Inviting means picking which launched campaign the creator joins.
function InviteDialog({
  creator,
  campaigns,
  es,
  onClose,
  onInvite,
}: {
  creator: BenchCreator;
  campaigns: CampaignOption[];
  es: boolean;
  onClose: () => void;
  onInvite: (campaignId: string) => void;
}) {
  const [picked, setPicked] = useState(
    () => campaigns.find((c) => c.tier === creator.tier)?.id ?? campaigns[0]?.id ?? "",
  );

  return (
    <Dialog
      title={es ? `Invitar a ${creator.name}` : `Invite ${creator.name}`}
      subtitle={
        es
          ? "Los creadores entran por una campaña: reciben su brief y su pago semanal."
          : "Creators join through a campaign: they get its brief and weekly pay."
      }
      closeLabel={es ? "Cerrar" : "Close"}
      onClose={onClose}
    >
      {campaigns.length === 0 ? (
        <div className={styles.inviteEmpty}>
          <Megaphone size={20} aria-hidden="true" />
          <p>
            {es
              ? "Lanza una campaña primero; después podrás invitar creadores a ella."
              : "Launch a campaign first; then you can invite creators to it."}
          </p>
          <Link href="/app/brand/campaigns/new" className={hub.primaryBtn}>
            {es ? "Crear campaña" : "Create campaign"}
          </Link>
        </div>
      ) : (
        <form
          className={styles.inviteForm}
          onSubmit={(event) => {
            event.preventDefault();
            if (picked) onInvite(picked);
          }}
        >
          <fieldset className={styles.inviteList}>
            <legend>{es ? "¿A qué campaña?" : "Which campaign?"}</legend>
            {campaigns.map((c) => {
              const match = c.tier === creator.tier;
              return (
                <label key={c.id} className={styles.inviteOption}>
                  <input
                    type="radio"
                    name="campaign"
                    checked={picked === c.id}
                    onChange={() => setPicked(c.id)}
                  />
                  <span className={styles.inviteText}>
                    <strong>{c.title}</strong>
                    <span>
                      {c.running ? (es ? "En curso" : "Running") : es ? "Recién lanzada" : "Just launched"}
                      {match ? (es ? " · mismo nivel" : " · same tier") : ""}
                    </span>
                  </span>
                  <TierBadge tier={c.tier} />
                </label>
              );
            })}
          </fieldset>
          <p className={styles.inviteHint}>
            {es
              ? `${creator.name} cobra $${creator.rateUsd} por video. Tiene 48 h para aceptar.`
              : `${creator.name} charges $${creator.rateUsd} per video and has 48 h to accept.`}
          </p>
          <div className={hub.actions}>
            <Link href="/app/brand/campaigns/new" className={hub.quietBtn}>
              <Plus size={15} aria-hidden="true" />
              {es ? "Campaña nueva" : "New campaign"}
            </Link>
            <button type="submit" className={hub.primaryBtn}>
              <Send size={15} aria-hidden="true" />
              {es ? "Enviar invitación" : "Send invite"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
