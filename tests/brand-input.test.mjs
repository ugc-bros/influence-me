import assert from "node:assert/strict";
import { test } from "node:test";
import { changedColumns, parseInput } from "../src/lib/api.ts";
import { brandRules, brandShape, newBrandRules, newBrandShape } from "../src/lib/brand-input.ts";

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
    country: null,
    charge_currency: null,
    onboarding_step: null,
  };
  assert.deepEqual(columns({}), {});
  assert.deepEqual(columns(none), {});
  assert.deepEqual(columns({ website_url: "", category: "  " }), {
    website_url: null,
    category: null,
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
    country: "US",
    charge_currency: "USD",
    onboarding_step: "target",
  };
  assert.deepEqual(columns(input), {
    ...input,
    name: "Café",
    website_url: "https://cafe.example/a",
    category: "Comida",
  });
  const refused = {
    name: ["", " ", "a".repeat(81), "a\0"],
    website_url: ["cafe.example", "javascript:alert(1)", "https://a.example/" + "a".repeat(2048)],
    category: ["a".repeat(81)],
    country: ["", "mx", "MEX", "ZZ", "UK"],
    charge_currency: ["", "mxn", "EUR"],
    onboarding_step: ["", "done"],
  };
  for (const [field, values] of Object.entries(refused)) {
    for (const value of values) refuses(brandRules, { [field]: value }, field);
  }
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
});
