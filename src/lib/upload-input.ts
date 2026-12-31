import { z } from "zod";
import { mediaType, maxVideoBytes, sha256 } from "./video.ts";

// What a person uploads through /api/v1/uploads, and the key of each file.

const string = z.string().nullish();
export const uploadShape = z.object({
  purpose: string, content_type: string, size: z.number().nullish(), checksum: string,
  brand_id: string, contract_id: string, deliverable_id: string,
});

const chooseType = "Ese tipo de archivo no se admite aquí.";
const mebibytes = (limit: number) =>
  z.int().min(1, "El archivo está vacío.").max(limit * 1024 * 1024, `El archivo pesa más de ${limit} MiB.`);
// Lowercase, as the database writes it: it becomes part of the key.
const id = z.guid().toLowerCase();

/** The images a brand logo may be, and how much it may weigh. The screen checks them before uploading. */
export const logoTypes = ["image/png", "image/jpeg", "image/webp"] as const;
export const maxLogoBytes = 5 * 1024 * 1024;

export const uploadRules = z.discriminatedUnion("purpose", [
  z.object({
    purpose: z.literal("logo"), brand_id: id, size: mebibytes(maxLogoBytes / 1024 / 1024), checksum: sha256,
    content_type: z.enum(logoTypes, chooseType),
  }),
  z.object({
    purpose: z.literal("evidence"), contract_id: id, size: mebibytes(10), checksum: sha256,
    content_type: z.enum(["image/png", "image/jpeg", "image/webp", "application/pdf"], chooseType),
  }),
  z.object({
    purpose: z.literal("deliverable_video"), deliverable_id: id, size: mebibytes(maxVideoBytes / 1024 / 1024),
    checksum: sha256, content_type: z.enum(mediaType.options, chooseType),
  }),
  z.object({
    purpose: z.enum(["portfolio_video", "test_video"]), size: mebibytes(maxVideoBytes / 1024 / 1024),
    checksum: sha256, content_type: z.enum(mediaType.options, chooseType),
  }),
]);
export type Upload = z.output<typeof uploadRules>;

export const logoFolder = (brandId: string) => `brands/${brandId}/logo`;
export const evidenceFolder = (contractId: string) => `contracts/${contractId}/evidence`;
export const deliverableFolder = (contractId: string, deliverableId: string) =>
  `contracts/${contractId}/deliverables/${deliverableId}`;
export const portfolioFolder = (creatorId: string) => `creators/${creatorId}/portfolio`;
export const testVideoFolder = (creatorId: string) => `creators/${creatorId}/test-videos`;

export const documentFolder = (contractId: string) => `contracts/${contractId}/document`;

export const stagingKey = (folder: string, uploadId: string) => `onset/staging/${folder}/${uploadId}`;
export const fileKey = (folder: string, uploadId: string) => `onset/${folder}/${uploadId}`;

/** Whether a key is of a file uploaded to this folder. Check it before saving or serving a key. */
export function isInFolder(key: string, folder: string) {
  const uploadId = key.split("/").at(-1)!;
  return z.uuidv4().safeParse(uploadId).success && key === fileKey(folder, uploadId);
}

const signatures = {
  "image/png": /^\x89PNG\r\n\x1a\n/,
  "image/jpeg": /^\xff\xd8\xff/,
  "image/webp": /^RIFF[^]{4}WEBP/,
  "application/pdf": /^%PDF-/,
};

/** shortcut: only checks the first bytes, decode the file if it is ever served inline or processed. */
export function isDocument(data: Uint8Array, type: keyof typeof signatures) {
  return signatures[type].test(Buffer.from(data.subarray(0, 16)).toString("latin1"));
}
