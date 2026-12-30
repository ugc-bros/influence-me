import { storedFile } from "@/app/api/storage/storage";
import { ApiError, queryData, type requireSession } from "@/lib/api";
import { chooseFormat, chooseSector, noPortfolioVideoMedia } from "@/lib/portfolio-input";
import { isInFolder, portfolioFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];

export const portfolioVideoFields = "id,brand_name,product_name,format_id,sector_id,language," +
  "video_asset_id,source_url,verification,is_featured,position,contract_id,created_at,updated_at";

export const portfolioVideoNotFound = () =>
  new ApiError(404, "portfolio_video_not_found", "No encontramos ese video de tu portafolio.");

const outcomes: Record<string, ApiError> = {
  limit_reached: new ApiError(409, "portfolio_video_limit_reached", "Tu portafolio ya tiene 24 videos."),
  invalid_format_id: new ApiError(400, "invalid_format_id", chooseFormat),
  invalid_sector_id: new ApiError(400, "invalid_sector_id", chooseSector),
  no_media: new ApiError(400, "invalid_video_asset_id", noPortfolioVideoMedia),
};

/** The error for an outcome of the portfolio functions other than saved. */
export function portfolioOutcomeError(outcome: string) {
  const error = outcomes[outcome];
  if (!error) throw new Error(`Unexpected portfolio outcome: ${outcome}`);
  return error;
}

const invalidPortfolioVideoKey = () =>
  new ApiError(400, "invalid_video_asset_id", "Ese video no está entre los archivos de tu portafolio.");

/** Checks that a key belongs to the Creator's portfolio folder and that its file exists. */
export async function requirePortfolioVideoFile(creatorId: string, key: string) {
  const invalid = invalidPortfolioVideoKey();
  if (!isInFolder(key, portfolioFolder(creatorId))) throw invalid;
  await fromStorage(storedFile(key), invalid);
}

/** The portfolio videos of a Creator, in their order. */
export async function listPortfolioVideos(db: Database, creatorId: string) {
  const rows = await db.from("portfolio_videos").select(portfolioVideoFields)
    .eq("creator_id", creatorId).order("position").order("created_at").order("id");
  return queryData(rows);
}
