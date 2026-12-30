import { z } from "zod";
import { parseInput, requireAdmin, route } from "@/lib/api";
import { listRefunds, refundStates } from "@/lib/refunds";

const query = z.object({ status: z.enum(refundStates).optional() });

export const GET = route(async (request) => {
  await requireAdmin(request);
  const { status } = parseInput(query, Object.fromEntries(new URL(request.url).searchParams));
  return Response.json({ refunds: await listRefunds(status) });
});
