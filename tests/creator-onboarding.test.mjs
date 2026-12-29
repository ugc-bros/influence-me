import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDraft, errorsOf, isChanged, missingSteps, nextStep, profileErrorsOf, refusalOf, stepKeys } from "../src/lib/creator-onboarding.ts";

const place = (key) => stepKeys.indexOf(key);
const complete = {
  ...emptyDraft, goal: "ugc_deals", plan: "pro", username: "ana", display_name: "Ana", country: "MX", state: "JAL", niches: ["1"],
  tagline: "UGC", bio: "Videos", accounts: [{ platform: "facebook", handle: "ana" }],
  details: { ...emptyDraft.details, legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01" },
};

test("tax details are offered once and never block the end", () => {
  assert.deepEqual(missingSteps(complete), []);
  assert.equal(nextStep(complete, place("profile")), stepKeys.length);
  const noPlan = { ...complete, plan: "" };
  assert.equal(nextStep(noPlan, place("details")), place("taxes"));
  assert.equal(nextStep(noPlan, place("taxes")), place("package"));
  assert.equal(nextStep({ ...complete, bio: "" }, place("package")), stepKeys.length);
});

test("the state is only for Mexico", () => {
  assert.deepEqual(errorsOf("profile", complete), {});
  assert.deepEqual(Object.keys(errorsOf("profile", { ...complete, state: "" })), ["state"]);
  assert.deepEqual(errorsOf("profile", { ...complete, country: "CO", state: "" }), {});
  assert.deepEqual(missingSteps({ ...complete, country: "CO", state: "" }), []);
  assert.deepEqual(Object.keys(errorsOf("profile", emptyDraft)).sort(), ["country", "display_name", "niches", "username"]);
});

test("the settings check the profile without its niches", () => {
  assert.deepEqual(profileErrorsOf({ ...complete, niches: [] }), {});
  assert.deepEqual(Object.keys(profileErrorsOf({ ...complete, state: "", bio: "x".repeat(301) })).sort(), ["bio", "state"]);
});

test("every message is in both languages", () => {
  const all = stepKeys.flatMap((key) => Object.values(errorsOf(key, emptyDraft)));
  all.push(...["username_taken", "invalid_state", "internal", "terms_pending"].flatMap((code) => Object.values(refusalOf("profile", code))));
  for (const message of all) assert.ok(message.length === 2 && message[0] && message[1] && message[0] !== message[1], String(message));
});

test("order does not count as a change, and a repeated account is refused", () => {
  assert.equal(isChanged("profile", { ...complete, niches: ["2", "1"] }, { ...complete, niches: ["1", "2"] }), false);
  assert.equal(isChanged("focus", { ...complete, goal: "multi_brand" }, complete), true);
  assert.deepEqual(Object.keys(errorsOf("accounts", { ...complete, accounts: [...complete.accounts, { platform: "facebook", handle: "@Ana" }] })), ["1"]);
});
