import { callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { listPortfolioVideos, portfolioOutcomeError, requirePortfolioVideoFile } from "@/lib/portfolio";
import { newPortfolioVideoRules, portfolioVideoShape } from "@/lib/portfolio-input";

const body = wholeBody(portfolioVideoShape);

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  return Response.json({ portfolio_videos: await listPortfolioVideos(db, creatorId) });
});

export const POST = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const input = parseInput(newPortfolioVideoRules, await readBody(request, body));
  const video_asset_id = input.video_asset_id || null;
  const source_url = input.source_url || null;
  if (video_asset_id) await requirePortfolioVideoFile(creatorId, video_asset_id);

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "create_portfolio_video",
    {
      profile_id: creatorId,
      new_video: {
        brand_name: input.brand_name, product_name: input.product_name,
        format_id: input.format_id, sector_id: input.sector_id, language: input.language,
        video_asset_id, source_url,
      },
    },
  );
  if (outcome !== "saved") throw portfolioOutcomeError(outcome);
  return Response.json(saved, { status: 201 });
});
