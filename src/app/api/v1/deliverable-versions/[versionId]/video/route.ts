import { z } from "zod";
import { readVideoPart } from "@/app/api/storage/storage";
import { ApiError, parseInput, queryData, requireSession, route } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { deliverableFolder, isInFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";
import { videoPart } from "@/lib/video";

type Version = { video_asset_id: string; deliverables: { id: string; contract_id: string } };

export const GET = route(async (request, { params }: { params: Promise<{ versionId: string }> }) => {
  const { db } = await requireSession(request);
  const { versionId } = await params;
  // The row policies only show it to the Creator of the Contract and the Members of its Brand.
  const version = isUuid(versionId) ? queryData(await db.from("deliverable_versions")
    .select("video_asset_id,deliverables!inner(id,contract_id)").eq("id", versionId).maybeSingle(),
  ) as unknown as Version | null : null;
  if (!version) throw new ApiError(404, "version_not_found", "No encontramos esa Versión.");

  const { part } = parseInput(z.object({ part: videoPart }), { part: new URL(request.url).searchParams.get("part") ?? "0" });
  const { id, contract_id } = version.deliverables;
  const missing = new ApiError(404, "video_not_found", "El video de esta Versión no está disponible.");
  if (!isInFolder(version.video_asset_id, deliverableFolder(contract_id, id))) throw missing;
  return fromStorage(readVideoPart(version.video_asset_id, part), missing);
});
