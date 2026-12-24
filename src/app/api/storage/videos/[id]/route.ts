import { GetObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { bytes, matchesVideoKey, maxVideoBytes, mediaType, videoPartBytes } from "@/lib/video";
import { MediaError, mediaResponse, privateBucket } from "@/app/api/storage/storage";

// Return bounded chunks. No reusable read URL or bucket credentials reach the browser.
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const id = z.uuid().parse((await params).id);
    const part = z.coerce.number().int().min(0).max(Math.ceil(maxVideoBytes / videoPartBytes) - 1)
      .parse(new URL(request.url).searchParams.get("part") ?? "0");
    const { data, error } = await db.from("workspace_deliverables").select("campaign_id,assignment_id,s3_key")
      .eq("id", id).single();
    if (error || !data?.s3_key || !data.assignment_id || !data.campaign_id
      || !matchesVideoKey(data.s3_key, data.campaign_id, data.assignment_id)) throw new MediaError(404);

    const { bucket, s3 } = privateBucket();
    const start = part * videoPartBytes;
    const result = await s3.send(new GetObjectCommand({
      Bucket: bucket, Key: data.s3_key, Range: `bytes=${start}-${start + videoPartBytes - 1}`,
    }));
    const total = bytes.safeParse(Number(result.ContentRange?.split("/")[1]));
    const type = mediaType.safeParse(result.ContentType);
    if (!result.Body || !total.success || !type.success || !result.LastModified ||
      Date.now() - result.LastModified.getTime() > 30 * 86400000 ||
      result.ContentLength !== Math.min(videoPartBytes, total.data - start)) {
      if (result.Body && "destroy" in result.Body) result.Body.destroy();
      throw new MediaError(404);
    }
    const chunk = await result.Body.transformToByteArray();
    return new Response(new Uint8Array(chunk), { headers: {
      "Content-Type": type.data, "X-Video-Bytes": String(total.data),
      "X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment",
    } });
  });
}
