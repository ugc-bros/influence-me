"use client";

import Image from "next/image";
import {
  Bookmark,
  Check,
  ChevronRight,
  Eye,
  Heart,
  MessageCircle,
  UserPlus,
  X,
} from "lucide-react";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./ClipViewer.module.css";

export interface ViewerClip {
  brand: string;
  format: string;
  views: string;
  durationSec: number;
  image: string;
}

export interface ViewerCreator {
  handle: string;
  name: string;
  photo: string | null;
  tint: string;
  clips: ViewerClip[];
}

// The Orbit Notes stills have real demo videos; every other clip plays a
// simulated preview in the viewer.
const CLIP_VIDEOS: Record<string, string> = {
  "/demo/orbit-v1.jpg": "/demo/orbit-v1.mp4",
  "/demo/orbit-v2.jpg": "/demo/orbit-v2.mp4",
};
const CLIP_PLATFORMS = ["tiktok", "instagram", "youtube"] as const;

export function parseCompactCount(label: string): number {
  const match = /^([\d.]+)\s*([km]?)$/i.exec(label.trim());
  if (!match) return 0;
  const unit = match[2].toLowerCase();
  const scale = unit === "m" ? 1_000_000 : unit === "k" ? 1_000 : 1;
  return Math.round(parseFloat(match[1]) * scale);
}

function formatCompact(num: number): string {
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  if (num >= 999_950) return `${trim(num / 1_000_000)}M`;
  if (num >= 999.5) return `${trim(num / 1_000)}K`;
  return Math.round(num).toLocaleString("en-US");
}

function creatorInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function CreatorAvatar({
  creator,
  size,
  className,
}: {
  creator: Pick<ViewerCreator, "name" | "photo" | "tint">;
  size: number;
  className?: string;
}) {
  if (creator.photo) {
    return (
      <Image
        src={creator.photo}
        alt={creator.name}
        width={size}
        height={size}
        className={className}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={creator.name}
      className={[className, styles.monogram].filter(Boolean).join(" ")}
      style={{ background: creator.tint, fontSize: Math.round(size * 0.36) }}
    >
      {creatorInitials(creator.name)}
    </span>
  );
}

// A dummy player over everything with demo stats in proportion to the clip's
// views. Render it through a portal: a filtered ancestor would trap it.
export function ClipViewer({
  creator,
  clipIndex,
  es,
  invited,
  onClose,
  onSelect,
  onInvite,
}: {
  creator: ViewerCreator;
  clipIndex: number;
  es: boolean;
  invited: boolean;
  onClose: () => void;
  onSelect: (idx: number) => void;
  onInvite: () => void;
}) {
  const clip = creator.clips[clipIndex];
  const video = CLIP_VIDEOS[clip.image];
  const platform = CLIP_PLATFORMS[clipIndex % CLIP_PLATFORMS.length];
  const views = parseCompactCount(clip.views);
  const stats = [
    { icon: Eye, value: formatCompact(views), label: es ? "Vistas" : "Views" },
    { icon: Heart, value: formatCompact(views * 0.072), label: es ? "Me gusta" : "Likes" },
    { icon: MessageCircle, value: formatCompact(views * 0.0046), label: es ? "Comentarios" : "Comments" },
    { icon: Bookmark, value: formatCompact(views * 0.011), label: es ? "Guardados" : "Saves" },
  ];
  const platformName =
    platform === "tiktok" ? "TikTok" : platform === "instagram" ? "Instagram" : "YouTube";
  const daysAgo = 3 + clipIndex * 4;
  const count = creator.clips.length;

  return (
    <div className={styles.viewerBackdrop} onClick={onClose}>
      <div
        className={styles.viewerPanel}
        role="dialog"
        aria-modal="true"
        aria-label={`${clip.brand} · ${clip.format}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.viewerMedia}>
          {video ? (
            <video
              key={video}
              src={video}
              poster={clip.image}
              autoPlay
              muted
              loop
              playsInline
              controls
            />
          ) : (
            <>
              <Image
                key={clip.image}
                src={clip.image}
                alt=""
                width={540}
                height={960}
                className={styles.viewerStill}
              />
              <span className={styles.viewerFakeBar} aria-hidden="true">
                <span
                  key={`${creator.handle}-${clipIndex}`}
                  style={{ animationDuration: `${clip.durationSec}s` }}
                />
              </span>
            </>
          )}
        </div>

        <div className={styles.viewerInfo}>
          <div className={styles.viewerTop}>
            <div className={styles.viewerCreator}>
              <CreatorAvatar creator={creator} size={36} className={styles.viewerAvatar} />
              <div>
                <strong>{creator.name}</strong>
                <span>@{creator.handle}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={styles.viewerClose}
              aria-label={es ? "Cerrar" : "Close"}
            >
              <X size={16} strokeWidth={2.4} />
            </button>
          </div>

          <div className={styles.viewerTitle}>
            <h3>{clip.brand}</h3>
            <span>
              {clip.format} · {clip.durationSec}s
            </span>
          </div>

          <div className={styles.viewerStats}>
            {stats.map(({ icon: Icon, value, label }) => (
              <div key={label} className={styles.viewerStat}>
                <Icon size={14} strokeWidth={2.2} />
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className={styles.viewerMeta}>
            <PlatformMark platform={platform} size={16} />
            <span>
              {es
                ? `Publicado en ${platformName} · hace ${daysAgo} días`
                : `Posted on ${platformName} · ${daysAgo} days ago`}
            </span>
          </div>
          <span className={styles.viewerApproved}>
            <Check size={12} strokeWidth={3} />
            {es ? "Aprobado por la marca a la primera" : "Approved by the brand on first review"}
          </span>

          <div className={styles.viewerNav}>
            <button
              type="button"
              onClick={() => onSelect((clipIndex - 1 + count) % count)}
              className={styles.viewerNavBtn}
              aria-label={es ? "Clip anterior" : "Previous clip"}
            >
              <ChevronRight size={16} style={{ transform: "rotate(180deg)" }} />
            </button>
            <span>
              {clipIndex + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => onSelect((clipIndex + 1) % count)}
              className={styles.viewerNavBtn}
              aria-label={es ? "Siguiente clip" : "Next clip"}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={invited ? onClose : onInvite}
            className={[styles.viewerInvite, invited ? styles.viewerInviteActive : ""]
              .filter(Boolean)
              .join(" ")}
          >
            {invited ? (
              <>
                <Check size={16} strokeWidth={2.8} />
                <span>{es ? "Ya está invitado" : "Already invited"}</span>
              </>
            ) : (
              <>
                <UserPlus size={16} strokeWidth={2.4} />
                <span>{es ? `Invitar a ${creator.name}` : `Invite ${creator.name}`}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
