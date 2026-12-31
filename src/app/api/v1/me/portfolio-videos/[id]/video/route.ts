import { z } from "zod";
import { readVideoPart } from "@/app/api/storage/storage";
import { ApiError, parseInput, queryData, route } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { requireCreator } from "@/lib/creator";
import { portfolioVideoNotFound } from "@/lib/portfolio";
import { isInFolder, portfolioFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";
import { videoPart } from "@/lib/video";

export const GET = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const { creatorId, db } = await requireCreator(request);
  const { id } = await params;
  const video = isUuid(id) ? queryData(await db.from("portfolio_videos")
    .select("video_asset_id").eq("id", id).eq("creator_id", creatorId).maybeSingle()) : null;
  if (!video) throw portfolioVideoNotFound();

  const { part } = parseInput(z.object({ part: videoPart }), { part: new URL(request.url).searchParams.get("part") ?? "0" });
  const missing = new ApiError(404, "video_not_found", "El archivo de este video no está disponible.");
  const key = video.video_asset_id as string | null;
  if (!key || !isInFolder(key, portfolioFolder(creatorId))) throw missing;
  return fromStorage(readVideoPart(key, part), missing);
});
