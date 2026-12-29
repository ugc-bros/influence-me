import { z } from "zod";
import { parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { type ContractContext, signContract } from "@/lib/contracts";

const body = wholeBody(z.object({ method: z.string().nullish() }));
// The only method: accepting inside the platform, as with the terms.
const rules = z.object({ method: z.literal("click", "Elige un método de firma de la lista.") });

export const POST = route(async (request, context: ContractContext) => {
  const session = await requireSession(request);
  const { method } = parseInput(rules, await readBody(request, body));
  return Response.json(await signContract(session, (await context.params).contractId, {
    signer_method: method,
    client_ip: clientIp(request.headers),
    client_agent: request.headers.get("user-agent") ?? "",
  }));
});
