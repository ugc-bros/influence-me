import { randomUUID } from "node:crypto";
import { storedFile } from "@/app/api/storage/storage";
import { ApiError, callServer, queryData, type requireSession, serverData, serverDatabase } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { byName, type CatalogItem } from "@/lib/catalog";
import { clientIp } from "@/lib/client-ip";
import { sortAccounts, type SocialAccount } from "@/lib/creator";
import type { AdminCreator, CreatorReview, CreatorStatus, TestVideo } from "@/lib/creator-review-view";
import { isInFolder, testVideoFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];
export type CreatorContext = { params: Promise<{ creatorId: string }> };

const invalidPosition = () => new ApiError(400, "invalid_position", "El video de prueba es el 1 o el 2.");

export function testVideoPosition(position: string) {
  if (position !== "1" && position !== "2") throw invalidPosition();
  return Number(position);
}

const refusals: Record<string, [status: number, code: string, message: string]> = {
  not_onboarding: [409, "creator_not_onboarding", "Tu perfil ya se envió a revisión o ya se revisó."],
  profile_incomplete: [409, "profile_incomplete", "Completa tu perfil antes de enviarlo a revisión."],
  identity_not_verified: [409, "identity_not_verified", "Termina tu Cuenta de pago en Stripe para validar tu identidad."],
  test_video_missing: [409, "test_video_missing", "Sube tu video de prueba antes de enviar tu perfil."],
  not_found: [404, "creator_not_found", "No encontramos a esa Creadora."],
  own_profile: [403, "own_profile", "No puedes decidir sobre tu propio perfil."],
  not_in_review: [409, "creator_not_in_review", "Este perfil ya no espera revisión."],
};

function requireSaved(outcome: string) {
  if (outcome === "saved") return;
  if (!refusals[outcome]) throw new Error(`Unexpected review outcome: ${outcome}`);
  throw new ApiError(...refusals[outcome]);
}

/** Saves a test video whose file the creator already uploaded. */
export async function saveTestVideo(creatorId: string, position: number, key: string) {
  const invalid = new ApiError(400, "invalid_video_asset_id", "Ese video no está entre tus videos de prueba.");
  if (!isInFolder(key, testVideoFolder(creatorId))) throw invalid;
  await fromStorage(storedFile(key), invalid);
  const [{ outcome, saved_position, saved_at }] = await callServer<{
    outcome: string; saved_position: number; saved_at: string;
  }>("save_creator_test_video", { profile_id: creatorId, video_position: position, video_key: key });
  requireSaved(outcome);
  return { position: saved_position, video_asset_id: key, updated_at: saved_at };
}

export async function submitForReview(creatorId: string) {
  const [{ outcome }] = await callServer<{ outcome: string }>("submit_creator_for_review", { profile_id: creatorId });
  requireSaved(outcome);
}

/** Where the creator is in Verification. The row policies only show them their own. */
export async function readReview(db: Database, creatorId: string): Promise<CreatorReview> {
  const [creator, details, videos] = await Promise.all([
    db.from("creators").select("status,submitted_at,academy_certified_at").eq("id", creatorId).single(),
    db.from("creator_private_details").select("review_note,identity_verified_at").eq("creator_id", creatorId).maybeSingle(),
    db.from("creator_test_videos").select("position,updated_at").eq("creator_id", creatorId).order("position"),
  ]);
  const { review_note = null, identity_verified_at = null } = queryData(details) ?? {};
  return { ...queryData(creator)!, review_note, identity_verified_at, test_videos: queryData(videos) } as CreatorReview;
}

const adminFields = "id,username,display_name,status,level,country,state,languages,tagline,bio,academy_certified_at,submitted_at,"
  + "creator_niches(niches(id,key,name)),social_accounts(id,platform,handle,url,verification),"
  + "creator_private_details(review_note),creator_test_videos(position,updated_at,reviewed_at,review_note)";

type Row = Omit<AdminCreator, "niches" | "review_note" | "test_videos"> & {
  creator_niches: { niches: CatalogItem }[];
  social_accounts: SocialAccount[];
  creator_private_details: { review_note: string | null } | null;
  creator_test_videos: TestVideo[];
};

function adminCreatorOf({ creator_niches, creator_private_details, creator_test_videos, ...creator }: Row): AdminCreator {
  return {
    ...creator,
    niches: creator_niches.map(({ niches }) => niches).sort(byName),
    social_accounts: sortAccounts(creator.social_accounts),
    review_note: creator_private_details?.review_note ?? null,
    test_videos: creator_test_videos.sort((a, b) => a.position - b.position),
  };
}

/** Up to 200 creators, the ones that have waited longest first. Only for Admins: nothing of their legal or tax data. */
export async function listCreatorsForReview(status?: CreatorStatus) {
  const creators = serverDatabase().from("creators").select(adminFields);
  const rows = serverData(await (status ? creators.eq("status", status) : creators)
    .order("submitted_at", { nullsFirst: false }).order("id").limit(200)) as unknown as Row[];
  return rows.map(adminCreatorOf);
}

/** Approves or rejects a profile that waits for review, once, and logs it. */
export async function reviewCreator(request: Request, adminId: string, creatorId: string, approved: boolean, note: string | null) {
  const [{ outcome }] = isUuid(creatorId) ? await callServer<{ outcome: string }>("review_creator", {
    reviewed_id: creatorId, admin_id: adminId, approved, note,
    client_ip: clientIp(request.headers), client_agent: request.headers.get("user-agent") ?? "", call_id: randomUUID(),
  }) : [{ outcome: "not_found" }];
  requireSaved(outcome);
  return adminCreatorOf(serverData(await serverDatabase().from("creators").select(adminFields)
    .eq("id", creatorId).single()) as unknown as Row);
}
