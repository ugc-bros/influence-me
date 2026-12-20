"use client";

import { getAmplifyBrowserClient } from "./amplify-client";
import { bytes, matchesVideoKey, mediaType, videoPartBytes } from "./video";
import type { Assignment } from "./deliverables";

export class ClipError extends Error {}

async function mediaRequest(path: string, body?: object, signal?: AbortSignal) {
  const session = await getAmplifyBrowserClient()?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new ClipError("Sign in again to access private videos.");
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
    cache: "no-store", signal,
  });
  if (!response.ok) {
    if (response.status === 403) throw new ClipError("Bedrock is disabled for this submission. No video report was saved.");
    if (response.status === 502) throw new ClipError("Bedrock could not verify this video. No simulation was substituted.");
    if (response.status === 422) throw new ClipError("The file does not match a supported video format.");
    if (response.status === 409) throw new ClipError("Refresh to check the latest version before trying again.");
    if (response.status === 503) throw new ClipError("Private video storage is unavailable. Please try again later.");
    throw new ClipError("Video unavailable. Check your session and assignment.");
  }
  return response;
}

export async function uploadVideo(job: Assignment, file: File, signal?: AbortSignal) {
  if (!mediaType.safeParse(file.type).success || !bytes.safeParse(file.size).success) {
    throw new ClipError("Choose an MP4, MOV, M4V or WebM video up to 100 MiB.");
  }
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const checksum = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const details = { assignmentId: job.id, size: file.size, contentType: file.type, checksum };
  const { uploadId, uploadUrl } = await (await mediaRequest("/api/storage/presign", details, signal)).json();
  const uploaded = await fetch(uploadUrl, {
    method: "PUT", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal,
    headers: { "Content-Type": file.type, "If-None-Match": "*" }, body: file,
  });
  if (!uploaded.ok) throw new ClipError("Upload failed. No submission was sent.");
  const { key } = await (await mediaRequest("/api/storage/complete", { ...details, uploadId }, signal)).json();
  if (!matchesVideoKey(key, job.campaign_id, job.id)) throw new ClipError("Could not confirm the video.");
  return key as string;
}

export async function loadVideo(id: string, signal: AbortSignal) {
  const parts: ArrayBuffer[] = [];
  let total = 0;
  let type = "";
  for (let offset = 0; offset === 0 || offset < total; offset += videoPartBytes) {
    const response = await mediaRequest(`/api/storage/videos/${id}?part=${parts.length}`, undefined, signal);
    const size = bytes.parse(Number(response.headers.get("X-Video-Bytes")));
    const mime = mediaType.parse(response.headers.get("Content-Type"));
    const data = await response.arrayBuffer();
    if ((offset && (total !== size || type !== mime)) || data.byteLength !== Math.min(videoPartBytes, size - offset)) {
      throw new ClipError("Incomplete video. Try again.");
    }
    parts.push(data);
    total = size;
    type = mime;
  }
  return new Blob(parts, { type });
}

export async function requestVideoReview(id: string) {
  const response = await mediaRequest("/api/ai/review/video", { id });
  return response.json();
}
