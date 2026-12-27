import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, changedColumns, parseInput, readBody, wholeBody } from "../src/lib/api.ts";
import {
  nichesRules, nichesShape, onboardingRules, onboardingShape, privateDetailsRules, privateDetailsShape, profileRules, profileShape,
  socialAccountRules, socialAccountsShape, taxProfileRules, taxProfileShape, usernameIdeas,
} from "../src/lib/creator-input.ts";

/** Checks, for each field, the values it stores and the ones it refuses. */
function check(rules, valid, field, { stored = [], refused = [] }) {
  for (const [value, expected] of stored) {
    assert.deepEqual(parseInput(rules, { ...valid, [field]: value })[field], expected, `${field}: ${value}`);
  }
  for (const value of refused) {
    assert.throws(() => parseInput(rules, { ...valid, [field]: value }), (error) => error instanceof ApiError
      && error.status === 400 && error.code === `invalid_${field}`, `${field}: ${JSON.stringify(value)}`);
  }
}

test("a field of the wrong type makes the whole body invalid", async () => {
  const send = (shape, body) => readBody(new Request("https://app.example", { method: "POST", body: JSON.stringify(body) }), wholeBody(shape));
  for (const [shape, body] of [
    [profileShape, { username: 7 }], [profileShape, { languages: "es" }], [profileShape, { languages: [1] }], [profileShape, []],
    [profileShape, null], [nichesShape, { niche_ids: "x" }], [nichesShape, { niche_ids: [1] }],
    [socialAccountsShape, { social_accounts: {} }], [socialAccountsShape, { social_accounts: ["x"] }],
    [socialAccountsShape, { social_accounts: [{ handle: 1 }] }], [privateDetailsShape, { birth_date: 19980501 }],
    [onboardingShape, { goal: 1 }], [onboardingShape, { plan_months: "6" }],
    [taxProfileShape, { consent: "true" }], [taxProfileShape, { zip_code: 44100 }],
  ]) await assert.rejects(send(shape, body), (error) => error.status === 400 && error.code === "invalid_body", JSON.stringify(body));
  assert.deepEqual(await send(profileShape, { bio: null }), { bio: null });
});

test("a profile keeps what did not arrive and erases what comes empty", () => {
  const columns = (input) => changedColumns(parseInput(profileRules, input));
  assert.deepEqual(columns({}), {});
  assert.deepEqual(columns({ username: null, display_name: null, state: null, languages: null, tagline: null, bio: null }), {});
  assert.deepEqual(columns({ state: "", languages: [], tagline: " ", bio: "" }), { state: null, languages: [], tagline: null, bio: null });
});

test("profile fields follow their rules", () => {
  const rule = (field, cases) => check(profileRules, {}, field, cases);
  rule("username", { stored: [[" Ana_UGC1 ", "ana_ugc1"], ["a".repeat(30), "a".repeat(30)]],
    refused: ["", "ab", "a".repeat(31), "ana ugc", "ána", "ana-ugc", "ana\n1"] });
  rule("display_name", { stored: [["  Jose\u0301 G. ", "José G."], ["😀".repeat(80), "😀".repeat(80)]],
    refused: ["", "  ", "a".repeat(81), "a\0b"] });
  rule("state", { stored: [["JAL", "JAL"], [" CMX ", "CMX"]], refused: ["jal", "XXX", "Jalisco"] });
  rule("country", { stored: [["MX", "MX"], ["CO", "CO"]], refused: ["", "mx", "XX", "México"] });
  rule("languages", { stored: [[["es", "en", "es"], ["es", "en"]]], refused: [["ES"], ["ru"], [null], [""]] });
  rule("tagline", { stored: [["a".repeat(90), "a".repeat(90)]], refused: ["a".repeat(91), "\0"] });
  rule("bio", { stored: [["a".repeat(300), "a".repeat(300)], ["\ud800", "\ufffd"]], refused: ["a".repeat(301)] });
});

test("onboarding answers follow their rules and cannot be erased", () => {
  assert.deepEqual(changedColumns(parseInput(onboardingRules, { goal: null })), {});
  const rule = (field, cases) => check(onboardingRules, {}, field, cases);
  rule("goal", { stored: [["ugc_deals", "ugc_deals"]], refused: ["", "other"] });
  rule("plan", { stored: [["pro", "pro"]], refused: ["", "scale"] });
  rule("plan_months", { stored: [[6, 6]], refused: [0, 3] });
});

test("ideas for a taken username are valid usernames", () => {
  assert.deepEqual(usernameIdeas("ana"), ["ana_ugc", "ana_mx", "ana_studio"]);
  for (const idea of usernameIdeas("a".repeat(30))) assert.equal(parseInput(profileRules, { username: idea }).username, idea);
});

test("niches are a list of identifiers", () => {
  const id = "0b0e7a52-6b5c-4d0e-9a51-0c9a3f1d2e4b";
  check(nichesRules, {}, "niche_ids", { stored: [[[], []], [[id], [id]]], refused: [undefined, null, ["x"], [id, null]] });
});

test("social accounts follow their rules", () => {
  const rule = (field, cases) => check(socialAccountRules, { platform: "tiktok", handle: "ana", url: "https://tiktok.com/@ana" }, field, cases);
  rule("platform", { stored: [["youtube", "youtube"], ["facebook", "facebook"]], refused: ["TikTok", "threads", "", null, undefined] });
  rule("handle", { stored: [[" @Ana.UGC_1 ", "ana.ugc_1"], ["Ñandu\u0301", "ñandú"], ["a·b-c", "a·b-c"], ["日本", "日本"]],
    refused: ["", "@", "@@ana", "ana ugc", "a".repeat(31), "ana/1", "😀", null] });
  const facebook = { platform: "facebook", handle: "a".repeat(50), url: "https://facebook.com/a" };
  assert.equal(parseInput(socialAccountRules, facebook).handle, facebook.handle);
  assert.throws(() => parseInput(socialAccountRules, { ...facebook, handle: "a".repeat(51) }), { code: "invalid_handle" });
  const long = "https://a.mx/" + "a".repeat(287);
  rule("url", {
    stored: [["https://tiktok.com", "https://tiktok.com"], [" HTTPS://TikTok.com/@Ana?a=b#c ", "https://TikTok.com/@Ana?a=b#c"],
      ["https://youtube.com/@ñandú", "https://youtube.com/@%C3%B1and%C3%BA"], ["https://a.mx/a b", "https://a.mx/a%20b"], [long, long]],
    refused: ["", null, "tiktok.com/@ana", "http://tiktok.com", "javascript:alert(1)", "https:tiktok.com", "https:///tiktok.com",
      "https://", "https://ana:x@tiktok.com", "https://@tiktok.com", "https://a.mx/\n1", "https://a.mx/%zz", "https://a.mx:x/", long + "a"],
  });
});

test("private details follow their rules", () => {
  const valid = { legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01" };
  assert.deepEqual(parseInput(privateDetailsRules, valid), { ...valid, phone: null, city: null });
  const rule = (field, cases) => check(privateDetailsRules, valid, field, cases);
  for (const name of ["legal_first_name", "legal_last_name"]) {
    rule(name, { stored: [["  Ana ", "Ana"]], refused: ["", " ", null, undefined, "a".repeat(101)] });
  }
  rule("birth_date", { stored: [["2000-02-29", "2000-02-29"]],
    refused: ["", null, undefined, "2001-02-29", "01/05/1998", "1998-5-1", "1998-05-01T00:00:00Z", "0000-01-01"] });
  rule("phone", { stored: [["(33) 1234-56.78", "3312345678"], ["+1 415 555 0100", "+14155550100"], ["", null], [null, null]],
    refused: ["123", "33123456789", "+0123456789", "--", "+123"] });
  rule("city", { stored: [[" ", null], ["a".repeat(100), "a".repeat(100)]], refused: ["a".repeat(101)] });
});

test("the tax profile follows its rules and never repeats the data", () => {
  const valid = { rfc: "GAMA980501AB1", legal_name: "Ana García", tax_regime: "626", zip_code: "44100", consent: true };
  const rule = (field, cases) => check(taxProfileRules, valid, field, cases);
  rule("consent", { stored: [[true, true]], refused: [false, null, undefined] });
  rule("rfc", { stored: [[" gama980501ab1 ", "GAMA980501AB1"], ["ÑAÑ&000229XX0", "ÑAÑ&000229XX0"]],
    refused: ["", null, "XAXX010101000", "XEXX010101000", "GAM980501AB1", "GAMA981301AB1", "GAMA980230AB1", "GAMA990229AB1",
      "GAMA980500AB1", "GAMA980501ABB", "GAMA-980501-AB1"] });
  rule("curp", { stored: [["gama980501mjcrrn09", "GAMA980501MJCRRN09"], ["", null], [null, null], [undefined, null]],
    refused: ["GAMA980501", "GAMA980501MXXRRN09", "GAMA980230MJCRRN09", "GAMA980501ZJCRRN09"] });
  rule("legal_name", { stored: [["a".repeat(300), "a".repeat(300)]], refused: ["", null, "a".repeat(301)] });
  rule("tax_regime", { stored: [[" 612 ", "612"]], refused: ["601", "", null] });
  rule("zip_code", { stored: [["01000", "01000"]], refused: ["4410", "441000", "4410a", null] });
  // The first rule that fails is the one reported.
  assert.throws(() => parseInput(taxProfileRules, {}), { code: "invalid_consent" });
  assert.throws(() => parseInput(taxProfileRules, { ...valid, rfc: "SECRETO", curp: "SECRETO" }),
    (error) => error.code === "invalid_rfc" && !error.message.includes("SECRETO"));
});

test("a required field cannot be left out", () => {
  const complete = [
    [nichesRules, { niche_ids: [] }],
    [socialAccountRules, { platform: "tiktok", handle: "ana", url: "https://tiktok.com/@ana" }],
    [privateDetailsRules, { legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01" }],
    [taxProfileRules, { rfc: "GAMA980501AB1", legal_name: "Ana García", tax_regime: "626", zip_code: "44100", consent: true }],
  ];
  for (const [rules, valid] of complete) for (const field of Object.keys(valid)) {
    const rest = { ...valid };
    delete rest[field];
    assert.throws(() => parseInput(rules, rest), { code: `invalid_${field}` }, field);
  }
});
