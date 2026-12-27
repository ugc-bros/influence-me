import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { analyzeClip, videoSettings } from "@/lib/bedrock-review";
import { assignmentSchema, deliverySchema } from "@/lib/deliverables";
import { inspectClip } from "@/lib/inspect-video";
import { bytes, matchesVideoKey, mediaType } from "@/lib/video";
import { MediaError, mediaResponse, privateBucket } from "@/app/api/storage/storage";

export function POST(request: Request) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const { id } = z.strictObject({ id: z.uuid() }).parse(await request.json());
    const delivery = await db.from("workspace_deliverables").select("*").eq("id", id).single();
    if (delivery.error || !delivery.data?.assignment_id) throw new MediaError(404);
    const item = deliverySchema.parse(delivery.data);
    const job = await db.from("campaign_assignments").select("*").eq("id", item.assignment_id).single();
    if (job.error || !job.data) throw new MediaError(404);
    const assignment = assignmentSchema.parse(job.data);
    // Campaign RLS is owner-only. The creator sees the shared assignment but not the campaign.
    const campaign = await db.from("workspace_campaigns").select("id").eq("id", assignment.campaign_id).single();
    if (campaign.error || !campaign.data || !item.s3_key ||
        !matchesVideoKey(item.s3_key, assignment.campaign_id, assignment.id)) throw new MediaError(404);
    if (item.status !== "pending_review" || item.ai_review_json) throw new MediaError(409);
    const settings = videoSettings(process.env, id);
    if (!settings) throw new MediaError(403);

    const { s3, bucket } = privateBucket();
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: item.s3_key }));
    const type = mediaType.safeParse(object.ContentType);
    if (!object.Body || !type.success || !bytes.safeParse(object.ContentLength).success ||
      !object.LastModified || Date.now() - object.LastModified.getTime() > 30 * 86400000) {
      if (object.Body && "destroy" in object.Body) object.Body.destroy();
      throw new MediaError(422);
    }
    const clip = await inspectClip(await object.Body.transformToByteArray(), type.data);
    // Reserve a single invocation for this approved version, including concurrent tabs.
    await s3.send(new PutObjectCommand({
      Bucket: bucket, Key: `onset/review-attempts/${id}`, Body: "1", IfNoneMatch: "*",
    }));
    const client = new BedrockRuntimeClient({ region: settings.region, maxAttempts: 1 });
    try {
      const report = await analyzeClip(settings, `s3://${bucket}/${item.s3_key}`, clip,
        assignment.brief_json, item.transcript,
        (command) => client.send(command, { abortSignal: AbortSignal.timeout(45000) }));
      const saved = await db.from("workspace_deliverables").update({ ai_review_json: report })
        .eq("id", id).eq("status", "pending_review").eq("updated_at", item.updated_at).select("*").single();
      if (saved.error) throw new MediaError(409);
      return Response.json(deliverySchema.parse(saved.data));
    } catch (error) {
      if (error instanceof MediaError) throw error;
      throw new MediaError(502);
    } finally {
      client.destroy();
    }
  });
}
