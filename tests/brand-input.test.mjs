import assert from "node:assert/strict";
import { test } from "node:test";
import { changedColumns, parseInput } from "../src/lib/api.ts";
import {
  brandRules,
  brandShape,
  memberInvitationRules,
  memberInvitationShape,
  newBrandRules,
  newBrandShape,
  onboardingRules,
  onboardingShape,
} from "../src/lib/brand-input.ts";

const refuses = (rules, input, field) =>
  assert.throws(
    () => parseInput(rules, input),
    (error) => error.status === 400 && error.code === `invalid_${field}`,
    JSON.stringify(input),
  );

test("editing a brand keeps what did not arrive and erases only what can be empty", () => {
  const columns = (input) => changedColumns(parseInput(brandRules, input));
  const none = {
    name: null,
    website_url: null,
    category: null,
    description: null,
    country: null,
    charge_currency: null,
    onboarding_step: null,
  };
  assert.deepEqual(columns({}), {});
  assert.deepEqual(columns(none), {});
  assert.deepEqual(columns({ website_url: "", category: "  ", description: "" }), {
    website_url: null,
    category: null,
    description: null,
  });
  assert.deepEqual(
    columns({
      status: "active",
      stripe_customer_id: "cus_1",
      referred_by_creator_id: "x",
      id: "x",
    }),
    {},
  );
  const input = {
    name: " Cafe\u0301 ",
    website_url: " https://cafe.example/a ",
    category: " Comida ",
    description: ` ${"é".repeat(500)} `,
    country: "US",
    charge_currency: "USD",
    onboarding_step: "target",
  };
  assert.deepEqual(columns(input), {
    ...input,
    name: "Café",
    website_url: "https://cafe.example/a",
    category: "Comida",
    description: "é".repeat(500),
  });
  const refused = {
    name: ["", " ", "a".repeat(81), "a\0"],
    website_url: ["cafe.example", "javascript:alert(1)", "https://a.example/" + "a".repeat(2048)],
    category: ["a".repeat(81)],
    description: ["a".repeat(501), "a\0"],
    country: ["", "mx", "MEX", "ZZ", "UK"],
    charge_currency: ["", "mxn", "EUR"],
    onboarding_step: ["", "done"],
  };
  for (const [field, values] of Object.entries(refused)) {
    for (const value of values) refuses(brandRules, { [field]: value }, field);
  }
});

test("an onboarding answer can be missing, but not empty", () => {
  const answers = {
    goal: "paid_ads",
    experience: "none",
    target_age_ranges: ["18_24"],
    target_description: "a".repeat(300),
  };
  assert.deepEqual(parseInput(onboardingRules, answers), answers);
  assert.deepEqual(parseInput(onboardingRules, { campaign_id: "x", status: "active" }), {});
  const none = Object.fromEntries(Object.keys(answers).map((field) => [field, null]));
  assert.deepEqual(parseInput(onboardingRules, none), none);
  assert.deepEqual(
    parseInput(onboardingRules, { target_age_ranges: ["55_plus", "18_24", "55_plus"] }),
    { target_age_ranges: ["18_24", "55_plus"] },
  );
  const refused = {
    goal: ["", "sell"],
    experience: ["", "never"],
    target_age_ranges: [[], ["13_17"], ["18_24", null]],
    target_description: ["", "  ", "a".repeat(301), "a\0"],
  };
  for (const [field, values] of Object.entries(refused)) {
    for (const value of values) refuses(onboardingRules, { [field]: value }, field);
  }
  for (const body of [{ goal: 7 }, { target_age_ranges: "18_24" }, { target_age_ranges: [7] }, []])
    assert.equal(onboardingShape.safeParse(body).success, false);
});

test("a new brand needs its name, country and currency", () => {
  const valid = { name: "Café", country: "MX", charge_currency: "MXN" };
  const code = (referral_code) =>
    parseInput(newBrandRules, { ...valid, referral_code }).referral_code;
  assert.deepEqual(parseInput(newBrandRules, valid), { ...valid, referral_code: null });
  assert.deepEqual([null, "", " ", " abc234 "].map(code), [null, null, null, "ABC234"]);
  for (const field of Object.keys(valid)) {
    for (const value of [undefined, null, ""])
      refuses(newBrandRules, { ...valid, [field]: value }, field);
  }
  refuses(newBrandRules, { ...valid, referral_code: "a\0b" }, "referral_code");
});

test("a brand field of the wrong type does not have the shape", () => {
  for (const shape of [brandShape, newBrandShape]) {
    for (const body of [{ name: 7 }, { country: ["MX"] }, null, []])
      assert.equal(shape.safeParse(body).success, false);
  }
  for (const body of [{ email: 7 }, { role_key: ["member"] }, null, []])
    assert.equal(memberInvitationShape.safeParse(body).success, false);
});

test("a member invitation normalizes the email and requires a role key", () => {
  assert.deepEqual(
    parseInput(memberInvitationRules, { email: " Ana+Team@Cafe.EXAMPLE ", role_key: " member " }),
    { email: "ana+team@cafe.example", role_key: "member" },
  );
  for (const email of [undefined, null, "", " ", "not-an-email", "a@b", "a@example.com\0", `${"a".repeat(250)}@x.com`]) {
    refuses(memberInvitationRules, { email, role_key: "member" }, "email");
  }
  for (const role_key of [undefined, null, "", " ", "a".repeat(81), "a\0b"]) {
    refuses(memberInvitationRules, { email: "ana@example.com", role_key }, "role_key");
  }
});
