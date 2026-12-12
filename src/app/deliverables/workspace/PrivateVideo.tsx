"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { ClipError, loadVideo } from "@/lib/video-client";

type VideoProps = { id: string; jump: { time: number } | null };

export function PrivateVideo({ id, jump, onClose }: VideoProps & { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open && !jump) return (
    <button className="btn btn-secondary" onClick={() => setOpen(true)}>
      <Play size={16} /> View private video
    </button>
  );
  return (
    <div className="space-y-2">
      <Player id={id} jump={jump} />
      <button className="text-action font-semibold" onClick={() => { setOpen(false); onClose(); }}>Close video</button>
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
    loadVideo(id, controller.signal).then((blob) => {
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch((e) => {
      if (!controller.signal.aborted) setError(e instanceof ClipError ? e.message : "Could not load video.");
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  if (error) return <p role="alert" className="text-error">{error}</p>;
  if (!url) return <p role="status">Loading private video…</p>;
  return (
    <video ref={player} onLoadedMetadata={(event) => {
      if (jump) {
        event.currentTarget.currentTime = jump.time;
        event.currentTarget.scrollIntoView({ block: "center" });
      }
    }} className="w-full max-h-96 rounded-lg bg-ink" controls playsInline src={url}
      aria-label="Submission video" onError={() => setError("This browser cannot play this file.")} />
  );
}
