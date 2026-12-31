import { z } from "zod";
import { readVideoPart } from "@/app/api/storage/storage";
import { ApiError, parseInput, requireAdmin, route, serverData, serverDatabase } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { testVideoPosition } from "@/lib/creator-review";
import { isInFolder, testVideoFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";
import { videoPart } from "@/lib/video";

export const GET = route(async (request, { params }: { params: Promise<{ creatorId: string; position: string }> }) => {
  await requireAdmin(request, { permission: "creator.verify" });
  const { creatorId, position } = await params;
  const video = isUuid(creatorId) ? serverData(await serverDatabase().from("creator_test_videos").select("video_asset_id")
    .eq("creator_id", creatorId).eq("position", testVideoPosition(position)).maybeSingle()) : null;
  if (!video) throw new ApiError(404, "test_video_not_found", "No encontramos ese video de prueba.");

  const { part } = parseInput(z.object({ part: videoPart }), { part: new URL(request.url).searchParams.get("part") ?? "0" });
  const missing = new ApiError(404, "video_not_found", "El archivo de este video no está disponible.");
  const key = video.video_asset_id as string;
  if (!isInFolder(key, testVideoFolder(creatorId.toLowerCase()))) throw missing;
  return fromStorage(readVideoPart(key, part), missing);
});
