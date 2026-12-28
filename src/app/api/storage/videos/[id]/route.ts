import { z } from "zod";
import { requireSession } from "@/lib/api";
import { matchesVideoKey, videoPart } from "@/lib/video";
import { MediaError, mediaResponse, readVideoPart } from "@/app/api/storage/storage";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const id = z.uuid().parse((await params).id);
    const part = videoPart.parse(new URL(request.url).searchParams.get("part") ?? "0");
    const { data, error } = await db.from("workspace_deliverables").select("campaign_id,assignment_id,s3_key")
      .eq("id", id).single();
    if (error || !data?.s3_key || !data.assignment_id || !data.campaign_id
      || !matchesVideoKey(data.s3_key, data.campaign_id, data.assignment_id)) throw new MediaError(404);
    return readVideoPart(data.s3_key, part, 30 * 86400000);
  });
}
