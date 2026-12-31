import { callServer, queryData, requireSession, route } from "@/lib/api";

export const GET = route(async (request) => {
  const { userId, db } = await requireSession(request);
  // Read as the caller, so a session that has ended is refused.
  queryData(await db.from("users").select("id").eq("id", userId).single());

  const invitations = await callServer("list_my_member_invitations", { account_id: userId });
  return Response.json({ invitations });
});
