import { callServer, route } from "@/lib/api";
import { readLegalText, termsNotPublished } from "@/lib/terms";

type Version = { id: string; version: number; file_key: string; sha256: string; published_at: string };

/** The current terms, in Markdown. Public: people can read them before signing in. */
export const GET = route(async () => {
  const [current] = await callServer<Version | undefined>("current_terms");
  if (!current) throw termsNotPublished();
  return Response.json({
    template_version_id: current.id, version: current.version,
    published_at: current.published_at, content: await readLegalText(current),
  });
});
