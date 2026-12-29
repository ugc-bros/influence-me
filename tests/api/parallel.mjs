import { readdirSync } from "node:fs";
import { describe } from "node:test";

// The tests of payout-account share a fake Stripe, so they run in order, in their own process.
const files = readdirSync(import.meta.dirname).filter((name) => name.endsWith(".test.mjs") && name !== "payout-account.test.mjs");
describe("api", { concurrency: Number(process.env.API_TESTS_AT_ONCE ?? 8) }, async () => {
  for (const name of files) await import(`./${name}`);
});
