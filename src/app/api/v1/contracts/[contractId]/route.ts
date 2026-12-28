import { requireSession, route } from "@/lib/api";
import { type ContractContext, readContract } from "@/lib/contracts";

export const GET = route(async (request, context: ContractContext) => {
  const { db } = await requireSession(request);
  return Response.json(await readContract(db, (await context.params).contractId));
});
