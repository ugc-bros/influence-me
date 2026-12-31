import { appOrigin, requireSession, route } from "@/lib/api";
import { type ContractContext, payContract } from "@/lib/contracts";

export const POST = route(async (request, context: ContractContext) => {
  const session = await requireSession(request);
  return Response.json(await payContract(session, (await context.params).contractId, appOrigin(request)));
});
