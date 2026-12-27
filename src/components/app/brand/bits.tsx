"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { DeliverableStatus } from "@/lib/brand-demo";
import { creatorOf } from "@/lib/use-brand-demo";
import { CreatorAvatar } from "../ClipViewer";
import hub from "./hub.module.css";

const STATUS_LABEL: Record<DeliverableStatus, [string, string]> = {
  planned: ["Planned", "Planeado"],
  filming: ["Filming", "Grabando"],
  review: ["In review", "En revisión"],
  changes: ["Changes requested", "Cambios pedidos"],
  approved: ["Approved", "Aprobado"],
  scheduled: ["Scheduled", "Programado"],
  published: ["Published", "Publicado"],
};

export function statusLabel(status: DeliverableStatus, es: boolean) {
  return STATUS_LABEL[status][es ? 1 : 0];
}

export function StatusChip({ status, es }: { status: DeliverableStatus; es: boolean }) {
  return <span className={`${hub.chip} ${hub[`chip_${status}`]}`}>{statusLabel(status, es)}</span>;
}

export function Face({ handle, size = 36 }: { handle: string; size?: number }) {
  const creator = creatorOf(handle);
  if (!creator) return null;
  return (
    <span className={hub.face} style={{ width: size, height: size }}>
      <CreatorAvatar creator={creator} size={size} className={hub.avatar} />
    </span>
  );
}

export function creatorName(handle: string) {
  return creatorOf(handle)?.name ?? handle;
}

export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: ReactNode[];
  actions?: ReactNode;
}) {
  return (
    <header className={hub.header}>
      <div className={hub.headerText}>
        <div className={hub.titleLine}>
          <h1>{title}</h1>
        </div>
        {meta && meta.length > 0 && (
          <p className={hub.headerSub}>
            {meta.map((item, i) => (
              <span key={i} style={{ display: "contents" }}>
                {i > 0 && (
                  <span className={hub.metaDot} aria-hidden="true">
                    ·
                  </span>
                )}
                <span>{item}</span>
              </span>
            ))}
          </p>
        )}
      </div>
      {actions && <div className={hub.headerActions}>{actions}</div>}
    </header>
  );
}

// A small modal: Escape and the backdrop close it.
export function Dialog({
  title,
  subtitle,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className={hub.dialogBackdrop} onClick={onClose}>
      <div
        className={hub.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={hub.dialogHead}>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className={hub.iconBtn} onClick={onClose} aria-label={closeLabel}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
