import { requireSession, route } from "@/lib/api";
import { type PeriodContext, readBreakdown } from "@/lib/contracts";

export const GET = route(async (request, context: PeriodContext) => {
  const { db } = await requireSession(request);
  return Response.json({ breakdown: await readBreakdown(db, (await context.params).periodId) });
});
