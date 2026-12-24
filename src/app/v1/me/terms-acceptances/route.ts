import { z } from "zod";
import { ApiError, callServer, queryData, readBody, requireSession, route } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { termsNotPublished } from "@/lib/terms";

type Acceptance = { template_version_id?: string | null };
const shape = z.object({ template_version_id: z.string().nullish() });
// Checked as a whole: any wrong type is an invalid body, not an invalid version.
const acceptance = z.custom<Acceptance>((value) => shape.safeParse(value).success);

export const POST = route(async (request) => {
  const { userId, db } = await requireSession(request, { pendingTerms: true });
  const input = await readBody(request, acceptance);
  // Read as the caller, so a session that has ended is refused before writing.
  queryData(await db.from("users").select("id").eq("id", userId).single());
  const [{ outcome, ...saved }] = await callServer<{ outcome: string }>("accept_terms", {
    account_id: userId, version_id: input.template_version_id ?? "",
    client_ip: clientIp(request.headers), client_agent: request.headers.get("user-agent") ?? "",
  });
  if (outcome === "not_published") throw termsNotPublished();
  if (outcome === "outdated") {
    throw new ApiError(409, "terms_outdated", "Los términos cambiaron. Léelos de nuevo para aceptarlos.");
  }
  return Response.json(saved, { status: 201 });
});
