"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Check, Play, Plus, Search, UserPlus, Users } from "lucide-react";
import demoCreators from "@/lib/demo-creators.json";
import { CREATOR_BENCH, type BenchCreator } from "@/lib/creator-bench";
import type { CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  saveWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { SegmentedControl } from "@/components/ui";
import { TierBadge } from "@/components/UiBadges";
import { ClipViewer, CreatorAvatar } from "./ClipViewer";
import dash from "./BrandDashboard.module.css";
import styles from "./BrandCreators.module.css";

type Tab = "discover" | "roster";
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
  const invited = profile.invitedCreators;
  const [tab, setTab] = useState<Tab>("discover");
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<TierFilter>("all");
  const [viewer, setViewer] = useState<{ handle: string; clip: number } | null>(null);

  const rosterCount = CREATOR_BENCH.filter((c) => invited.includes(c.handle)).length;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CREATOR_BENCH.filter((c) => {
      if (tab === "roster" && !invited.includes(c.handle)) return false;
      if (tier !== "all" && c.tier !== tier) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.niches.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [tab, tier, query, invited]);

  const viewerCreator = viewer
    ? CREATOR_BENCH.find((c) => c.handle === viewer.handle) ?? null
    : null;

  function toggleInvite(handle: string) {
    saveWorkspaceProfile({
      invitedCreators: invited.includes(handle)
        ? invited.filter((h) => h !== handle)
        : [...invited, handle],
    });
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
    <div className={dash.page}>
      <header className={dash.header}>
        <div className={dash.headerText}>
          <div className={dash.titleLine}>
            <h1>{es ? "Creadores" : "Creators"}</h1>
          </div>
          <p className={dash.headerSub}>
            <span>
              {CREATOR_BENCH.length} {es ? "creadores verificados" : "vetted creators"}
            </span>
            <span className={dash.metaDot} aria-hidden="true">·</span>
            <span>
              {rosterCount} {es ? "en tu roster" : "in your roster"}
            </span>
          </p>
        </div>
        <div className={dash.headerActions}>
          <Link href="/creators" className={dash.ghostBtn}>
            <span>{es ? "Catálogo público" : "Public catalog"}</span>
            <ArrowUpRight size={15} />
          </Link>
          <Link href="/app/brand/campaigns/new" className={dash.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={dash.limeAccent} />
            <span>{es ? "Nueva campaña" : "New campaign"}</span>
          </Link>
        </div>
      </header>

      <div className={styles.toolbar}>
        <SegmentedControl
          label={es ? "Vista" : "View"}
          variant="studio"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: "discover" as const, label: `${es ? "Descubrir" : "Discover"} ${CREATOR_BENCH.length}` },
            { value: "roster" as const, label: `${es ? "Mi roster" : "My roster"} ${rosterCount}` },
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
              ? es ? "Tu roster está vacío" : "Your roster is empty"
              : es ? "Ningún creador coincide" : "No creators match"}
          </strong>
          <p>
            {tab === "roster" && rosterCount === 0
              ? es
                ? "Invita creadores desde Descubrir y aparecerán aquí."
                : "Invite creators from Discover and they will show up here."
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
              invited={invited.includes(creator.handle)}
              onInvite={() => toggleInvite(creator.handle)}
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
            invited={invited.includes(viewerCreator.handle)}
            onClose={() => setViewer(null)}
            onSelect={(clip) => setViewer({ handle: viewerCreator.handle, clip })}
            onInvite={() => toggleInvite(viewerCreator.handle)}
          />,
          document.body,
        )}
    </div>
  );
}

function CreatorCard({
  creator,
  es,
  invited,
  onInvite,
  onOpenClip,
}: {
  creator: BenchCreator;
  es: boolean;
  invited: boolean;
  onInvite: () => void;
  onOpenClip: (clip: number) => void;
}) {
  const catalog = CATALOG.get(creator.handle);
  return (
    <article className={[styles.card, invited ? styles.cardInvited : ""].filter(Boolean).join(" ")}>
      <div className={styles.head}>
        <CreatorAvatar creator={creator} size={52} className={styles.avatar} />
        <div className={styles.identity}>
          <div className={styles.nameRow}>
            <strong>{creator.name}</strong>
            <TierBadge tier={creator.tier as CreatorTier} />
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
          <button
            type="button"
            onClick={onInvite}
            className={invited ? styles.invitedBtn : styles.inviteBtn}
            aria-pressed={invited}
          >
            {invited ? <Check size={14} strokeWidth={2.8} /> : <UserPlus size={14} />}
            <span>{invited ? (es ? "En tu roster" : "In your roster") : es ? "Invitar" : "Invite"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
