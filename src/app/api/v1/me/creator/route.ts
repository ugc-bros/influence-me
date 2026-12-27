import { randomBytes } from "node:crypto";
import { ApiError, changedColumns, parseInput, queryData, readBody, requireSession, route, serverDatabase, wholeBody } from "@/lib/api";
import { profile, profileFields, requireCreator, savedProfile } from "@/lib/creator";
import { profileRules, profileShape } from "@/lib/creator-input";

const body = wholeBody(profileShape);

/** 50 random bits. A repeated code is so unlikely that it is enough for the database to refuse it. */
function newReferralCode() {
  return Array.from(randomBytes(10), (byte) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[byte & 31]).join("");
}

export const POST = route(async (request) => {
  const { userId, db } = await requireSession(request);
  // Read as the caller, so a session that has ended is refused before writing.
  const memberships = queryData(
    await db.from("brand_members").select("id").eq("user_id", userId).limit(1),
  );
  // shortcut: a brand created at this same instant is missed; if it matters, create the
  // profile in a function that locks the user.
  if (memberships!.length) {
    throw new ApiError(
      409,
      "already_brand_member",
      "Tu cuenta es de una Marca. Entra con otra para crear tu perfil de Creadora.",
    );
  }

  const input = await readBody(request, body);
  const columns = changedColumns(parseInput(profileRules, {
    ...input, username: input.username ?? "", display_name: input.display_name ?? "",
  }));
  const created = await serverDatabase().from("creators")
    .insert({ ...columns, user_id: userId, referral_code: newReferralCode() }).select(profileFields).single();
  return Response.json(savedProfile(created), { status: 201 });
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
