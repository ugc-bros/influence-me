import { randomBytes } from "node:crypto";
import { ApiError, callServer, changedColumns, parseInput, queryData, readBody, requireSession, route, serverDatabase, wholeBody } from "@/lib/api";
import { profile, profileFields, requireCreator, savedProfile } from "@/lib/creator";
import { profileRules, profileShape } from "@/lib/creator-input";

const body = wholeBody(profileShape);
const refusals: Record<string, [number, string]> = {
  already_creator: [409, "Ya tienes un perfil de Creadora."],
  already_brand_member: [409, "Tu cuenta es de una Marca. Entra con otra para crear tu perfil de Creadora."],
  username_taken: [409, "Ese nombre de usuario ya está tomado. Elige otro."],
};

/** 50 random bits. A repeated code is so unlikely that it is enough for the database to refuse it. */
function newReferralCode() {
  return Array.from(randomBytes(10), (byte) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[byte & 31]).join("");
}

export const POST = route(async (request) => {
  const { userId, db } = await requireSession(request);
  // Read as the caller, so a session that has ended is refused before writing.
  queryData(await db.from("users").select("id").eq("id", userId).single());

  const input = await readBody(request, body);
  const columns = changedColumns(parseInput(profileRules, {
    ...input, username: input.username ?? "", display_name: input.display_name ?? "",
  }));
  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>("create_creator", {
    account_id: userId,
    new_username: columns.username,
    new_display_name: columns.display_name,
    new_country: (columns.country as string | null | undefined) ?? null,
    new_state: (columns.state as string | null | undefined) ?? null,
    new_languages: (columns.languages as string[] | undefined) ?? [],
    new_tagline: (columns.tagline as string | null | undefined) ?? null,
    new_bio: (columns.bio as string | null | undefined) ?? null,
    new_referral_code: newReferralCode(),
  });
  if (outcome !== "saved") {
    const [status, message] = refusals[outcome];
    throw new ApiError(status, outcome, message);
  }
  return Response.json(saved, { status: 201 });
});

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  return Response.json(profile(queryData(await db.from("creators").select(profileFields).eq("id", creatorId).single())));
});

export const PATCH = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const columns = changedColumns(parseInput(profileRules, await readBody(request, body)));
  return Response.json(savedProfile(await serverDatabase().from("creators")
    .update({ ...columns, updated_at: new Date().toISOString() }).eq("id", creatorId).select(profileFields).single()));
});
