import { callServer, changedColumns, parseInput, readBody, route, serverData, serverDatabase, wholeBody } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { requireCreator } from "@/lib/creator";
import { portfolioOutcomeError, portfolioVideoNotFound, requirePortfolioVideoFile } from "@/lib/portfolio";
import { portfolioVideoChangesRules, portfolioVideoShape } from "@/lib/portfolio-input";

const body = wholeBody(portfolioVideoShape);
type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (request, { params }: Context) => {
  const { creatorId } = await requireCreator(request);
  const { id } = await params;
  if (!isUuid(id)) throw portfolioVideoNotFound();
  const changes = changedColumns(parseInput(portfolioVideoChangesRules, await readBody(request, body)));
  if (typeof changes.video_asset_id === "string") {
    await requirePortfolioVideoFile(creatorId, changes.video_asset_id);
  }

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "update_portfolio_video", { profile_id: creatorId, video_id: id, changes },
  );
  if (outcome === "not_found") throw portfolioVideoNotFound();
  if (outcome !== "saved") throw portfolioOutcomeError(outcome);
  return Response.json(saved);
});

export const DELETE = route(async (request, { params }: Context) => {
  const { creatorId } = await requireCreator(request);
  const { id } = await params;
  if (!isUuid(id)) throw portfolioVideoNotFound();
  const deleted = serverData(await serverDatabase().from("portfolio_videos")
    .delete().eq("id", id).eq("creator_id", creatorId).select("id"));
  if (!deleted?.length) throw portfolioVideoNotFound();
  return new Response(null, { status: 204 });
});
