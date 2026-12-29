import { readdirSync } from "node:fs";
import { describe } from "node:test";

// Runs the tests of every file here at the same time, not only the files.
// The tests of these files change rows or a fake server that another test of the same file reads.
const inOrder = ["creator.test.mjs", "payout-account.test.mjs", "plans.test.mjs"];
const files = readdirSync(import.meta.dirname).filter((name) => name.endsWith(".test.mjs"));

describe("api", { concurrency: 8 }, async () => {
  for (const name of inOrder) describe(name, { concurrency: 1 }, () => import(`./${name}`));
  for (const name of files) if (!inOrder.includes(name)) await import(`./${name}`);
});
