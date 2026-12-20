import { createClient } from "@aws-amplifygen3/backend-client-js";
import { S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { z } from "zod";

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
    if (error instanceof MediaError) status = error.status;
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

// A per-request client keeps every read under the caller's RLS policies.
export function userDatabase(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new MediaError(401);
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new MediaError(503);
  return createClient(url, key, {
    webTokenProvider: () => token,
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export async function assignedCreator(db: ReturnType<typeof userDatabase>, id: string) {
  const [me, job] = await Promise.all([
    db.from("profiles").select("creator_code").eq("role", "creator").single(),
    db.from("campaign_assignments").select("campaign_id,creator_code").eq("id", id).single(),
  ]);
  if (me.error || job.error || !me.data?.creator_code ||
      job.data?.creator_code !== me.data.creator_code) throw new MediaError(404);
  const open = await db.from("deliverables").select("id")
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
