import { requireSession, route } from "@/lib/api";
import { type ContractContext, readDocument } from "@/lib/contracts";

export const GET = route(async (request, context: ContractContext) => {
  const { db } = await requireSession(request);
  return Response.json(await readDocument(db, (await context.params).contractId));
});
