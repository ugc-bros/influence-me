"use client";

import { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { ClipError, loadVideo } from "@/lib/video-client";
import { Alert, OnsetButton } from "@/components/ui";
import styles from "./workspace.module.css";

type VideoProps = { id: string; jump: { time: number } | null };

export function PrivateVideo({
  id,
  jump,
  onClose,
}: VideoProps & { onClose: () => void }) {
  const [open, setOpen] = useState(false);

  if (!open && !jump) {
    return (
      <div>
        <OnsetButton
          type="button"
          variant="secondary"
          size="md"
          onClick={() => setOpen(true)}
        >
          <Play size={15} fill="currentColor" aria-hidden="true" />
          <span>View private video</span>
        </OnsetButton>
      </div>
    );
  }

  return (
    <div className={styles.videoShell}>
      <Player id={id} jump={jump} />
      <div>
        <button
          type="button"
          className={styles.textLink}
          onClick={() => {
            setOpen(false);
            onClose();
          }}
        >
          <span className="inline-flex items-center gap-1">
            <X size={14} aria-hidden="true" />
            <span>Close video</span>
          </span>
        </button>
      </div>
    </div>
  );
}

function Player({ id, jump }: VideoProps) {
  const player = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = player.current;
    if (!jump || !video) return;
    video.pause();
    video.currentTime = jump.time;
    video.scrollIntoView({ block: "center" });
  }, [jump]);

  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    loadVideo(id, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(
            e instanceof ClipError ? e.message : "Could not load video.",
          );
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!url) {
    return (
      <p role="status" className={styles.loadingText}>
        Loading private video...
      </p>
    );
  }

  return (
    <div className={styles.videoBezel}>
      <video
        ref={player}
        onLoadedMetadata={(event) => {
          if (jump) {
            event.currentTarget.currentTime = jump.time;
            event.currentTarget.scrollIntoView({ block: "center" });
          }
        }}
        className={styles.videoElement}
        controls
        playsInline
        src={url}
        aria-label="Submission video"
        onError={() => setError("This browser cannot play this file.")}
      />
    </div>
  );
}
