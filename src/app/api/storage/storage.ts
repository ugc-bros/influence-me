import { createHash } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { ApiError, type userDatabase } from "@/lib/api";
import { bytes, mediaType, videoPartBytes } from "@/lib/video";

export class MediaError extends Error {
  constructor(readonly status: number) {
    super("Video unavailable");
  }
}

export async function mediaResponse(handle: () => Promise<Response>) {
  try {
    const response = await handle();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    let status = 503;
    if (error instanceof MediaError || error instanceof ApiError) status = error.status;
    else if (error instanceof z.ZodError || error instanceof SyntaxError) status = 400;
    else if (error instanceof S3ServiceException) {
      const code = error.$metadata.httpStatusCode;
      if (code === 404) status = 404;
      if (code === 412 || code === 409) status = 409;
    }
    return Response.json({ error: "Video unavailable" }, {
      status, headers: { "Cache-Control": "private, no-store" },
    });
  }
}

export async function assignedCreator(db: ReturnType<typeof userDatabase>, id: string) {
  const [me, job] = await Promise.all([
    db.from("profiles").select("creator_code").eq("role", "creator").single(),
    db.from("campaign_assignments").select("campaign_id,creator_code").eq("id", id).single(),
  ]);
  if (me.error || job.error || !me.data?.creator_code ||
      job.data?.creator_code !== me.data.creator_code) throw new MediaError(404);
  const open = await db.from("workspace_deliverables").select("id")
    .eq("assignment_id", id).neq("status", "changes_requested").limit(1);
  if (open.error) throw new MediaError(503);
  if (open.data?.length) throw new MediaError(409);
  return z.uuid().parse(job.data.campaign_id);
}

export function privateBucket() {
  const bucket = process.env.BUCKET_NAME;
  const region = process.env.BUCKET_REGION;
  if (!bucket || !region) throw new MediaError(503);
  const endpoint = process.env.ONSET_LOCAL_S3_ENDPOINT;
  const local = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.AMPLIFY_BACKEND_URL ?? "");
  if (endpoint || local) {
    const accessKeyId = process.env.ONSET_LOCAL_ACCESS_KEY;
    const secretAccessKey = process.env.ONSET_LOCAL_SECRET_KEY;
    if (!local || !endpoint || !/^http:\/\/127\.0\.0\.1:\d+$/.test(endpoint) ||
        !accessKeyId || !secretAccessKey) throw new MediaError(503);
    return { bucket, s3: new S3Client({
      region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey },
    }) };
  }
  return { bucket, s3: new S3Client({ region }) };
}

type UploadedFile<Type extends string = string> = { contentType: Type; size: number; checksum: string };

/** A URL that uploads exactly this file, once, to a staging key. */
export function signUpload(key: string, file: UploadedFile) {
  const { bucket, s3 } = privateBucket();
  const command = new PutObjectCommand({
    Bucket: bucket, Key: key, ContentType: file.contentType, ContentLength: file.size,
    ChecksumSHA256: file.checksum, IfNoneMatch: "*",
  });
  return getSignedUrl(s3, command, {
    expiresIn: 120, signableHeaders: new Set(["content-type", "content-length", "if-none-match"]),
  });
}

/** Checks the staged file and copies it to its final key. */
export async function finishUpload<Type extends string>(
  stagingKey: string, key: string, file: UploadedFile<Type>,
  isValid: (body: Uint8Array, type: Type) => boolean | Promise<boolean>,
) {
  const { bucket, s3 } = privateBucket();
  const staged = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: stagingKey }));
  if (!staged.Body || staged.ContentLength !== file.size || staged.ContentType !== file.contentType) {
    if (staged.Body && "destroy" in staged.Body) staged.Body.destroy();
    throw new MediaError(422);
  }
  const body = await staged.Body.transformToByteArray();
  if (body.byteLength !== file.size || createHash("sha256").update(body).digest("base64") !== file.checksum
    || !await isValid(body, file.contentType)) throw new MediaError(422);

  await saveFile(key, body, file);
}

/** Only the server can create a final object, once. Staging URLs can never mutate it. */
export async function saveFile(key: string, body: Uint8Array, { contentType, checksum }: Omit<UploadedFile, "size">) {
  const { bucket, s3 } = privateBucket();
  await s3.send(new PutObjectCommand({
    Bucket: bucket, Key: key, Body: body, ContentLength: body.byteLength,
    ContentType: contentType, ChecksumSHA256: checksum, IfNoneMatch: "*",
  }));
}

/** The metadata of a file in the private bucket. A missing one fails with the storage's 404. */
export async function storedFile(key: string) {
  const { bucket, s3 } = privateBucket();
  return s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
}

/** A URL that reads one file for 2 minutes. */
export function signDownload(key: string) {
  const { bucket, s3 } = privateBucket();
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 120 });
}

/** The text of one file. */
export async function readText(key: string) {
  const { bucket, s3 } = privateBucket();
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!Body) throw new MediaError(404);
  return Body.transformToString("utf-8");
}

/** One bounded chunk of a video. No reusable read URL or bucket credentials reach the browser. */
export async function readVideoPart(key: string, part: number, maxAgeMs = Infinity) {
  const { bucket, s3 } = privateBucket();
  const start = part * videoPartBytes;
  const result = await s3.send(new GetObjectCommand({
    Bucket: bucket, Key: key, Range: `bytes=${start}-${start + videoPartBytes - 1}`,
  }));
  const total = bytes.safeParse(Number(result.ContentRange?.split("/")[1]));
  const type = mediaType.safeParse(result.ContentType);
  if (!result.Body || !total.success || !type.success || !result.LastModified ||
    Date.now() - result.LastModified.getTime() > maxAgeMs ||
    result.ContentLength !== Math.min(videoPartBytes, total.data - start)) {
    if (result.Body && "destroy" in result.Body) result.Body.destroy();
    throw new MediaError(404);
  }
  const chunk = await result.Body.transformToByteArray();
  return new Response(new Uint8Array(chunk), { headers: {
    "Content-Type": type.data, "X-Video-Bytes": String(total.data),
    "X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment",
  } });
}
