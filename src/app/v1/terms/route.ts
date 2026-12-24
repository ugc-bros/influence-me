import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { callServer, route } from "@/lib/api";
import { termsNotPublished } from "@/lib/terms";

type Version = { id: string; version: number; file_key: string; sha256: string; published_at: string };

/** The current terms, in Markdown. Public: people can read them before signing in. */
export const GET = route(async () => {
  const [current] = await callServer<Version | undefined>("current_terms");
  if (!current) throw termsNotPublished();
  if (!/^[\w-]+\.md$/.test(current.file_key)) throw new Error(`Invalid terms file: ${current.file_key}`);
  const content = await readFile(join(process.cwd(), "legal", current.file_key));
  // Better to fail than to show a text other than the published one.
  if (createHash("sha256").update(content).digest("hex") !== current.sha256) {
    throw new Error(`${current.file_key} is not the text that was published.`);
  }
  return Response.json({
    template_version_id: current.id, version: current.version,
    published_at: current.published_at, content: content.toString("utf8"),
  });
});
