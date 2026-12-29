import { requireSession, route } from "@/lib/api";
import { type ContractContext, listDeliverables } from "@/lib/contracts";

export const GET = route(async (request, context: ContractContext) => {
  const { db } = await requireSession(request);
  return Response.json({ deliverables: await listDeliverables(db, (await context.params).contractId) });
});
