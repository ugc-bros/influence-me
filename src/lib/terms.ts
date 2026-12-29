import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ApiError } from "@/lib/api";

export const termsNotPublished = () => new ApiError(404, "terms_not_published", "Todavía no hay términos publicados.");

/** The text of a published version of a legal template, from the repository. */
export async function readLegalText({ file_key, sha256 }: { file_key: string; sha256: string }) {
  if (!/^[\w-]+\.md$/.test(file_key)) throw new Error(`Invalid legal file: ${file_key}`);
  const content = await readFile(join(process.cwd(), "legal", file_key));
  // Better to fail than to show a text other than the published one.
  if (createHash("sha256").update(content).digest("hex") !== sha256) {
    throw new Error(`${file_key} is not the text that was published.`);
  }
  return content.toString("utf8");
}
