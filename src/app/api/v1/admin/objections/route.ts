import { z } from "zod";
import { parseInput, requireAdmin, route } from "@/lib/api";
import { listObjections } from "@/lib/admin-objections";
import { objectionStates } from "@/lib/objections";

const query = z.object({ status: z.enum(objectionStates).optional() });

export const GET = route(async (request) => {
  await requireAdmin(request);
  const { status } = parseInput(query, Object.fromEntries(new URL(request.url).searchParams));
  return Response.json({ objections: await listObjections(status) });
});
