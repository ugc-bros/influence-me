"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { ClipError, loadVideo } from "@/lib/video-client";

export function PrivateVideo({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return (
    <button className="btn btn-secondary" onClick={() => setOpen(true)}>
      <Play size={16} /> View private video
    </button>
  );
  return (
    <div className="space-y-2">
      <Player id={id} />
      <button className="text-action font-semibold" onClick={() => setOpen(false)}>Close video</button>
    </div>
  );
}

function Player({ id }: { id: string }) {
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
    <video className="w-full max-h-96 rounded-lg bg-ink" controls playsInline src={url}
      aria-label="Submission video" onError={() => setError("This browser cannot play this file.")} />
  );
}
