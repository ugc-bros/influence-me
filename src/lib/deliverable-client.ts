"use client";

import { getAmplifyBrowserClient } from "./amplify-client";
import { callApi } from "./api-client";
import type { PublicationPlatform } from "./publication-link";
import { bytes, mediaType, videoPartBytes } from "./video";

// The Classic UGC files a Creator uploads for a Deliverable, the Brand's decision, and the Canvas Publications.

export type DeliverableVersion = {
  id: string;
  round: number;
  submitted_at: string;
  decision: "approved" | "changes_requested" | "auto_approved" | null;
  decision_comment: string | null;
  decided_at: string | null;
};

export type DeliverableStatus = "pending" | "submitted" | "changes_requested" | "approved" | "missed" | "excused";

export type Publication = {
  id: string;
  social_account_id: string;
  platform: PublicationPlatform;
  url: string;
  external_post_id: string;
  published_at: string;
};

export type DeliverableRow = {
  id: string;
  period_id: string;
  sequence: number;
  due_at: string;
  status: DeliverableStatus;
  validation: "valid" | "invalid" | null;
  invalid_reason: string | null;
  created_at: string;
  updated_at: string;
  versions: DeliverableVersion[];
  publication: Publication | null;
};

export type Decision = "approved" | "changes_requested";

/** A failure with a code the screens translate. */
export class DeliverableError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function api<T>(path: string, body?: object): Promise<T> {
  const result = await callApi<T>(path, body);
  if (!result.data) throw new DeliverableError(result.code ?? "internal");
  return result.data;
}

type UploadDetails =
  | { purpose: "deliverable_video"; deliverable_id: string }
  | { purpose: "logo"; brand_id: string };

/** Uploads a file through the signed upload, completes it and gives its key. */
export async function uploadFile(details: UploadDetails, file: File, signal?: AbortSignal) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const checksum = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const body = { ...details, content_type: file.type, size: file.size, checksum };
  const started = await api<{ upload_id: string; upload_url: string }>("/api/v1/uploads", body);
  const uploaded = await fetch(started.upload_url, {
    method: "PUT", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal,
    headers: { "Content-Type": file.type, "If-None-Match": "*" }, body: file,
  });
  if (!uploaded.ok) {
    throw new DeliverableError(uploadCode(uploaded.status));
  }
  const { file_key } = await api<{ file_key: string }>(`/api/v1/uploads/${started.upload_id}/complete`, body);
  return file_key;
}

/** Uploads the video through the signed upload, completes it and saves the Version. */
export async function uploadDeliverableVersion(deliverableId: string, file: File, signal?: AbortSignal) {
  if (!mediaType.safeParse(file.type).success || !bytes.safeParse(file.size).success) {
    throw new DeliverableError("invalid_video_file");
  }
  const video_asset_id = await uploadFile({ purpose: "deliverable_video", deliverable_id: deliverableId }, file, signal);
  return api<DeliverableVersion>(`/api/v1/deliverables/${deliverableId}/versions`, { video_asset_id });
}

function uploadCode(status: number) {
  return status === 409 || status === 412 ? "upload_repeated" : "upload_failed";
}

/** Writes the Brand's decision on a Version. */
export function decideDeliverableVersion(versionId: string, decision: Decision, comment: string | null) {
  return api<DeliverableVersion>(`/api/v1/deliverable-versions/${versionId}/decision`, {
    decision, decision_comment: comment,
  });
}

/** Records the Publication of a Canvas Deliverable. The API reads the id of the post from the link. */
export function recordPublication(deliverableId: string, input: {
  social_account_id: string; platform: PublicationPlatform; url: string; published_at: string;
}) {
  return api<Publication>(`/api/v1/deliverables/${deliverableId}/publication`, input);
}

/** Reads the video of a Version, part by part, for a signed-in party of the Contract. */
export async function loadDeliverableVideo(versionId: string, signal?: AbortSignal) {
  const session = await getAmplifyBrowserClient()?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new DeliverableError("unauthenticated");
  const parts: ArrayBuffer[] = [];
  let total = 0;
  let type = "";
  for (let offset = 0; offset === 0 || offset < total; offset += videoPartBytes) {
    const response = await fetch(`/api/v1/deliverable-versions/${versionId}/video?part=${parts.length}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal,
    });
    if (!response.ok) {
      throw new DeliverableError(response.status === 404 ? "video_not_found" : response.status === 401 ? "unauthenticated" : "video_unavailable");
    }
    const size = bytes.safeParse(Number(response.headers.get("X-Video-Bytes")));
    const mime = mediaType.safeParse(response.headers.get("Content-Type"));
    const data = await response.arrayBuffer();
    if (!size.success || !mime.success || data.byteLength !== Math.min(videoPartBytes, size.data - offset) ||
        (offset && (total !== size.data || type !== mime.data))) {
      throw new DeliverableError("video_unavailable");
    }
    parts.push(data);
    total = size.data;
    type = mime.data;
  }
  return new Blob(parts, { type });
}
