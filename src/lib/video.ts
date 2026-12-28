import { z } from "zod";

export const maxVideoBytes = 100 * 1024 * 1024;
export const videoPartBytes = 4 * 1024 * 1024;
export const mediaType = z.enum(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"]);
export const bytes = z.int().min(1).max(maxVideoBytes);
export const videoPart = z.coerce.number().int().min(0).max(Math.ceil(maxVideoBytes / videoPartBytes) - 1);
export const sha256 = z.base64().length(44).refine((s) => s.endsWith("=") && !s.endsWith("=="));
export const uploadRequest = z.strictObject({
  assignmentId: z.uuid(), contentType: mediaType, size: bytes,
  checksum: sha256,
});
export const completeRequest = uploadRequest.extend({ uploadId: z.uuidv4() });

export function videoKey(campaign: string, assignment: string, upload: string) {
  return `onset/videos/${z.uuid().parse(campaign)}/${z.uuid().parse(assignment)}/${z.uuidv4().parse(upload)}`;
}

export function matchesVideoKey(key: string, campaign: string, assignment: string) {
  const id = z.uuidv4().safeParse(key.split("/").at(-1));
  return id.success && key === videoKey(campaign, assignment, id.data);
}
