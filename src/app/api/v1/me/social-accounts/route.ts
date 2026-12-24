import { ApiError, callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator, sortAccounts, type SocialAccount } from "@/lib/creator";
import { socialAccountRules, socialAccountsShape } from "@/lib/creator-input";

const body = wholeBody(socialAccountsShape);
const invalid = (message: string) => new ApiError(400, "invalid_social_accounts", message);

export const PUT = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const { social_accounts: list } = await readBody(request, body);
  if (!list) throw invalid("Manda la lista de tus cuentas.");
  const seen = new Set<string>();
  const accounts = list.map((item) => {
    // One at a time, so the error names the field of the account and not the list.
    const account = parseInput(socialAccountRules, item ?? {});
    const key = `${account.platform} ${account.handle}`;
    if (seen.has(key)) throw invalid("Hay una cuenta repetida.");
    seen.add(key);
    return account;
  });
  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: SocialAccount[] }>(
    "set_creator_social_accounts", { profile_id: creatorId, accounts });
  if (outcome === "in_use") {
    throw new ApiError(409, "social_account_in_use", "No puedes quitar una cuenta en la que ya publicaste videos de un Contrato.");
  }
  return Response.json({ social_accounts: sortAccounts(saved) });
});
