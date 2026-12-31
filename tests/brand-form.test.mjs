import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bodyOf,
  clearsTaxProfile,
  countryOptions,
  currencyOf,
  emptyForm,
  errorsOf,
  formOf,
  logoProblemOf,
  logoRefusalOf,
  refusalOf,
  refusals,
  settingsBodyOf,
  settingsErrorsOf,
} from "../src/lib/brand-form.ts";

const brand = {
  id: "1",
  name: "Café",
  website_url: null,
  category: null,
  description: null,
  country: "MX",
  charge_currency: "MXN",
  onboarding_step: "goal",
  role: "owner",
};

test("a new brand sends its country with the currency that goes with it", () => {
  const form = { ...emptyForm("ABC234"), name: "Café", country: "MX" };
  assert.deepEqual(bodyOf(form, true), {
    name: "Café",
    country: "MX",
    charge_currency: "MXN",
    referral_code: "ABC234",
  });
  assert.deepEqual(errorsOf(form, true), {});
  assert.equal(currencyOf("US"), "USD");
  assert.deepEqual(Object.keys(errorsOf(emptyForm(""), true)), ["name", "country"]);
});

test("a saved brand fills the form, and an emptied field is sent empty", () => {
  const form = formOf(brand);
  assert.deepEqual(bodyOf(form, false), {
    name: "Café",
    website_url: "",
    category: "",
    description: "",
    country: "MX",
    charge_currency: "MXN",
  });
  assert.deepEqual(errorsOf(form, false), {});
});

test("the settings send only what they show, and check only that", () => {
  const form = { ...formOf(brand), website_url: "cafe.example", category: "x".repeat(81), country: "" };
  assert.deepEqual(settingsBodyOf(form), { name: "Café", website_url: "https://cafe.example", description: "" });
  assert.deepEqual(settingsErrorsOf(form), {});
  assert.deepEqual(Object.keys(settingsErrorsOf({ ...form, name: " ", description: "x".repeat(501) })), ["name", "description"]);
});

test("a website works with or without https", () => {
  const send = (website_url) => bodyOf({ ...formOf(brand), website_url }, false).website_url;
  assert.equal(send(" cafe.example/menu "), "https://cafe.example/menu");
  assert.equal(send("http://cafe.example"), "http://cafe.example");
  for (const website_url of ["javascript:alert(1)", "not a site"]) {
    assert.deepEqual(Object.keys(errorsOf({ ...formOf(brand), website_url }, false)), [
      "website_url",
    ]);
  }
});

test("an error of the API goes to its field, or to the whole form", () => {
  assert.deepEqual(Object.keys(refusalOf("invalid_referral_code")), ["referral_code"]);
  assert.match(refusalOf("already_creator").form[0], /another email/);
  for (const code of ["internal", "invalid_body", "invalid_charge_currency"])
    assert.match(refusalOf(code).form[0], /try again/);
});

test("every country has a name, in order", () => {
  assert.equal(countryOptions.length, 249);
  assert.ok(countryOptions.every(([code, name]) => name && name !== code));
  assert.equal(countryOptions[0][1], "Afghanistan");
});

test("switching between Mexico and another country warns that saved tax details will be cleared", () => {
  assert.equal(clearsTaxProfile("MX", "US"), true);
  assert.equal(clearsTaxProfile("US", "MX"), true);
  assert.equal(clearsTaxProfile("US", "CA"), false);
  assert.equal(clearsTaxProfile("MX", "MX"), false);
  assert.equal(clearsTaxProfile("MX", ""), false);
});

test("a logo is a PNG, JPEG or WebP of up to 5 MiB", () => {
  assert.equal(logoProblemOf({ type: "image/png", size: 1 }), undefined);
  assert.equal(logoProblemOf({ type: "image/webp", size: 5 * 1024 * 1024 }), undefined);
  assert.match(logoProblemOf({ type: "image/gif", size: 1 })[0], /PNG, JPEG or WebP/);
  assert.match(logoProblemOf({ type: "image/png", size: 5 * 1024 * 1024 + 1 })[0], /5 MiB/);
  assert.match(logoProblemOf({ type: "image/png", size: 0 })[1], /5 MiB/);
});

test("an error while saving the logo has its own message, or the refusal of the API", () => {
  assert.deepEqual(logoRefusalOf("invalid_content_type"), logoProblemOf({ type: "image/gif", size: 1 }));
  assert.match(logoRefusalOf("upload_failed")[0], /upload the logo/);
  assert.match(logoRefusalOf("upload_not_found")[1], /expiró/);
  assert.deepEqual(logoRefusalOf("permission_required"), refusals.permission_required);
  assert.deepEqual(logoRefusalOf("unauthenticated"), refusals.unauthenticated);
  assert.deepEqual(logoRefusalOf("terms_pending"), refusals.terms_pending);
  assert.deepEqual(logoRefusalOf("brand_not_found"), refusals.brand_not_found);
  assert.match(logoRefusalOf("internal")[0], /try again/);
  for (const code of [
    "invalid_content_type",
    "invalid_size",
    "upload_failed",
    "upload_repeated",
    "invalid_file",
    "upload_not_found",
    "permission_required",
    "unauthenticated",
    "terms_pending",
    "brand_not_found",
    "internal",
  ]) {
    const [en, es] = logoRefusalOf(code);
    assert.ok(en && es && en !== es, code);
  }
});
