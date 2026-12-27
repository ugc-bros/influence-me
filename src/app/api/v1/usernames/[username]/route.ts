import { parseInput, requireSession, route, serverData, serverDatabase } from "@/lib/api";
import { usernameIdeas, usernameRules } from "@/lib/creator-input";

/** Whether a username is free. Saving the profile decides: someone can take it in between. */
export const GET = route(async (request, context: { params: Promise<{ username: string }> }) => {
  const { userId } = await requireSession(request);
  const { username } = parseInput(usernameRules, await context.params);
  const ideas = usernameIdeas(username);
  const rows = serverData(await serverDatabase().from("creators").select("username,user_id")
    .in("username", [username, ...ideas])) as { username: string; user_id: string }[];
  const available = !rows.some((row) => row.username === username && row.user_id !== userId);
  const taken = new Set(rows.map((row) => row.username));
  return Response.json({ username, available, suggestions: available ? [] : ideas.filter((idea) => !taken.has(idea)) });
});
