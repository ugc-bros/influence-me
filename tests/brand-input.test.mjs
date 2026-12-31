import assert from "node:assert/strict";
import { test } from "node:test";
import { changedColumns, parseInput } from "../src/lib/api.ts";
import {
  brandRules,
  brandShape,
  brandTaxProfileRules,
  brandTaxProfileShape,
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
    logo_file_key: null,
    country: null,
    charge_currency: null,
    onboarding_step: null,
  };
  assert.deepEqual(columns({}), {});
  assert.deepEqual(columns(none), {});
  assert.deepEqual(columns({ website_url: "", category: "  ", description: "", logo_file_key: " " }), {
    website_url: null,
    category: null,
    description: null,
    logo_file_key: null,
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
  const logo_file_key = "onset/brands/2f0f4e8a-9c1b-4d5e-8a7b-6c3d2e1f0a9b/logo/7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const input = {
    name: " Cafe\u0301 ",
    website_url: " https://cafe.example/a ",
    category: " Comida ",
    description: ` ${"é".repeat(500)} `,
    logo_file_key: ` ${logo_file_key} `,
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
    logo_file_key,
  });
  const refused = {
    name: ["", " ", "a".repeat(81), "a\0"],
    website_url: ["cafe.example", "javascript:alert(1)", "https://a.example/" + "a".repeat(2048)],
    category: ["a".repeat(81)],
    description: ["a".repeat(501), "a\0"],
    logo_file_key: ["a".repeat(201), "a\0"],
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
  for (const shape of [brandShape, newBrandShape, brandTaxProfileShape]) {
    for (const body of [{ name: 7 }, { country: ["MX"] }, { rfc: 123 }, null, []]) {
      if (shape === brandTaxProfileShape && "name" in (body ?? {})) continue;
      if (shape === brandTaxProfileShape && "country" in (body ?? {})) continue;
      if (shape !== brandTaxProfileShape && body && "rfc" in body) continue;
      assert.equal(shape.safeParse(body).success, false);
    }
  }
  for (const body of [{ email: 7 }, { role_key: ["member"] }, null, []])
    assert.equal(memberInvitationShape.safeParse(body).success, false);
  assert.equal(brandShape.safeParse({ logo_file_key: 7 }).success, false);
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

test("a Mexican brand accepts company and individual RFCs with matching SAT catalogs", () => {
  const mx = brandTaxProfileRules("MX");
  const company = {
    rfc: " caf240229ab1 ",
    legal_name: " Cafe\u0301 Lupita S.A. de C.V. ",
    tax_regime: " 601 ",
    zip_code: " 06700 ",
    cfdi_use: " g03 ",
  };
  assert.deepEqual(parseInput(mx, company), {
    rfc: "CAF240229AB1",
    legal_name: "Café Lupita S.A. de C.V.",
    tax_regime: "601",
    zip_code: "06700",
    cfdi_use: "G03",
  });

  const individual = {
    rfc: "veoi950815h1a",
    legal_name: "Ana Vega",
    tax_regime: "612",
    zip_code: "44100",
    cfdi_use: "d01",
  };
  assert.deepEqual(parseInput(mx, individual), {
    rfc: "VEOI950815H1A",
    legal_name: "Ana Vega",
    tax_regime: "612",
    zip_code: "44100",
    cfdi_use: "D01",
  });

  // Generic RFCs and bad dates are refused for MX brands; messages never echo the input.
  for (const rfc of ["XAXX010101000", "XEXX010101000", "CAF230229AB1", "BAD-RFC", ""]) {
    assert.throws(
      () => parseInput(mx, { ...company, rfc }),
      (error) => error.status === 400 && error.code === "invalid_rfc" && !error.message.includes(rfc || "X"),
    );
  }
  // Regime and CFDI use must match entity type (PM vs PF).
  refuses(mx, { ...company, tax_regime: "605" }, "tax_regime");
  refuses(mx, { ...company, cfdi_use: "D01" }, "cfdi_use");
  refuses(mx, { ...individual, tax_regime: "601" }, "tax_regime");
  refuses(mx, { ...company, zip_code: "94107-1234" }, "zip_code");
  refuses(mx, { ...company, legal_name: " " }, "legal_name");
  refuses(mx, { ...company, legal_name: "a".repeat(301) }, "legal_name");
});

test("a foreign brand accepts only the generic foreign RFC, regime 616, CFDI S01 and flexible zip", () => {
  const foreign = brandTaxProfileRules("US");
  const valid = {
    rfc: " xexx010101000 ",
    legal_name: " Orbit Notes Inc. ",
    tax_regime: " 616 ",
    zip_code: " SW1A 1AA ",
    cfdi_use: " s01 ",
  };
  assert.deepEqual(parseInput(foreign, valid), {
    rfc: "XEXX010101000",
    legal_name: "Orbit Notes Inc.",
    tax_regime: "616",
    zip_code: "SW1A 1AA",
    cfdi_use: "S01",
  });

  refuses(foreign, { ...valid, rfc: "CAF240229AB1" }, "rfc");
  refuses(foreign, { ...valid, rfc: "XAXX010101000" }, "rfc");
  refuses(foreign, { ...valid, tax_regime: "601" }, "tax_regime");
  refuses(foreign, { ...valid, cfdi_use: "G03" }, "cfdi_use");
  refuses(foreign, { ...valid, zip_code: "" }, "zip_code");
  refuses(foreign, { ...valid, zip_code: "1".repeat(21) }, "zip_code");
});
