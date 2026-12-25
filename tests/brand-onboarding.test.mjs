import assert from "node:assert/strict";
import { test } from "node:test";
import { onboardingRules, onboardingSteps } from "../src/lib/brand-input.ts";
import {
  bodyOf,
  draftOf,
  errorsOf,
  isChanged,
  options,
  planIndex,
  refusalOf,
  resumeIndex,
  stepNames,
  steps,
} from "../src/lib/brand-onboarding.ts";

const empty = draftOf({ name: "Café", website_url: null });
const answered = draftOf({
  name: "Café",
  goal: "paid_ads",
  experience: "none",
  target_age_ranges: ["18_24", "25_34"],
  target_description: "Students",
});

test("the steps follow the order of the API", () => {
  assert.deepEqual(
    steps.map(({ key }) => key),
    onboardingSteps.slice(0, planIndex),
  );
  assert.equal(stepNames.length, onboardingSteps.length);
});

test("the API accepts every option", () => {
  for (const field of ["goal", "experience"])
    for (const [key] of options[field])
      assert.ok(onboardingRules.safeParse({ [field]: key }).success);
  const target_age_ranges = options.target_age_ranges.map(([key]) => key);
  assert.ok(onboardingRules.safeParse({ target_age_ranges }).success);
});

test("it resumes at the saved step, and never past a missing answer", () => {
  assert.equal(resumeIndex("goal", empty), 0);
  assert.equal(resumeIndex("research", answered), 4);
  assert.equal(resumeIndex("plan", answered), planIndex);
  assert.equal(resumeIndex("build", answered), planIndex);
  assert.equal(resumeIndex("plan", empty), 0);
  assert.equal(resumeIndex("plan", { ...answered, target_description: "" }), 2);
  // Answers ahead of the saved step do not move it.
  assert.equal(resumeIndex("experience", answered), 1);
});

test("goal, experience and target are required; website is not", () => {
  assert.deepEqual(Object.keys(errorsOf("goal", empty)), ["goal"]);
  assert.deepEqual(Object.keys(errorsOf("experience", empty)), ["experience"]);
  assert.deepEqual(Object.keys(errorsOf("target", empty)), [
    "target_age_ranges",
    "target_description",
  ]);
  assert.deepEqual(errorsOf("website", empty), {});
  assert.deepEqual(errorsOf("research", empty), {});
  assert.deepEqual(Object.keys(errorsOf("research", { ...empty, name: " " })), ["name"]);
  for (const step of steps) assert.deepEqual(errorsOf(step.key, answered), {});
});

test("each step sends only its fields", () => {
  assert.deepEqual(bodyOf("goal", answered), { goal: "paid_ads" });
  assert.deepEqual(bodyOf("website", { ...answered, website_url: "cafe.example" }), {
    website_url: "https://cafe.example",
  });
});

test("choosing the same ages in another order is not a change", () => {
  const ages = { ...answered, target_age_ranges: ["25_34", "18_24"] };
  assert.equal(isChanged("target", ages, answered), false);
  assert.equal(isChanged("target", { ...ages, target_description: "All" }, answered), true);
});

test("an error of the API goes to its field, or to the whole step", () => {
  assert.deepEqual(Object.keys(refusalOf("target", "invalid_target_description")), [
    "target_description",
  ]);
  assert.match(refusalOf("goal", "permission_required").form, /role/);
  for (const code of ["internal", "invalid_onboarding_step", "invalid_name"])
    assert.match(refusalOf("goal", code).form, /try again/);
});
