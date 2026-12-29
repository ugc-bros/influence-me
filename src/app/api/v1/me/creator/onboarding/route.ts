import { changedColumns, parseInput, queryData, readBody, route, serverData, serverDatabase, wholeBody } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { onboardingRules, onboardingShape } from "@/lib/creator-input";

const body = wholeBody(onboardingShape);
const fields = "goal,plan,plan_months";

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  const answers = queryData(await db.from("creator_onboarding_answers").select(fields).eq("creator_id", creatorId).maybeSingle());
  return Response.json(answers ?? { goal: null, plan: null, plan_months: null });
});

export const PATCH = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const columns = changedColumns(parseInput(onboardingRules, await readBody(request, body)));
  // An upsert only writes the columns it receives.
  return Response.json(serverData(await serverDatabase().from("creator_onboarding_answers")
    .upsert({ ...columns, creator_id: creatorId, updated_at: new Date().toISOString() }).select(fields).single()));
});
