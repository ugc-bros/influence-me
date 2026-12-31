"use client";

import { useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import { Alert } from "@/components/ui";
import type { Text } from "@/lib/creator-onboarding";
import { DeliverableError, loadVideoParts } from "@/lib/deliverable-client";
import styles from "./VideoViewer.module.css";

const errors: Record<string, Text> = {
  video_not_found: ["The file of this video is not available.", "El archivo de este video no está disponible."],
  video_unavailable: ["The video could not be loaded. Try again.", "No se pudo cargar el video. Inténtalo de nuevo."],
  unauthenticated: ["Sign in again to continue.", "Inicia sesión de nuevo para continuar."],
};

/** Shows and hides a private video. It downloads the file only when opened. */
export function VideoViewer({ path, label, es }: { path: string; label: string; es: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.videoBlock}>
      <button
        type="button"
        className={styles.videoToggle}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={14} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
        <span>{open ? es ? "Ocultar video" : "Hide video" : es ? "Ver video" : "View video"}</span>
      </button>
      {open && <Player path={path} label={label} es={es} />}
    </div>
  );
}

function Player({ path, label, es }: { path: string; label: string; es: boolean }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    loadVideoParts(path, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e instanceof DeliverableError ? e.code : "video_unavailable");
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (error) return <Alert tone="error">{(errors[error] ?? errors.video_unavailable)[es ? 1 : 0]}</Alert>;
  if (!url) {
    return (
      <p role="status" className={styles.note}>
        {es ? "Cargando video..." : "Loading video..."}
      </p>
    );
  }
  return (
    <div className={styles.playerWrap}>
      <video
        className={styles.video}
        controls
        playsInline
        src={url}
        aria-label={label}
        onError={() => setError("video_unavailable")}
      />
    </div>
  );
}
