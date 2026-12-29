import { requireSession, route } from "@/lib/api";
import { type ContractContext, listPeriods } from "@/lib/contracts";

export const GET = route(async (request, context: ContractContext) => {
  const { db } = await requireSession(request);
  return Response.json({ periods: await listPeriods(db, (await context.params).contractId) });
});
