import assert from "node:assert/strict";
import { test } from "node:test";
import { limits } from "../src/lib/creator-fields.ts";

function check(field, pairs) {
  for (const [typed, kept] of pairs) assert.equal(limits[field](typed), kept, `${field}: ${typed}`);
}

test("a phone stops at 10 digits, or at 15 after a +", () => check("phone", [
  ["2".repeat(39), "2".repeat(10)], ["33 1234-5678 99abc", "33 1234-5678"], ["+1 415 555 0100", "+1 415 555 0100"],
  ["+" + "1".repeat(30), "+" + "1".repeat(15)], ["52 33 1234 5678", "+523312345678"], ["", ""],
]));

test("official codes keep only their characters and length", () => {
  check("rfc", [["gama-980501-ab1999", "GAMA980501AB1"], ["ñu&a980501ab1", "ÑU&A980501AB1"]]);
  check("curp", [["gama980501mjcrrn09zz", "GAMA980501MJCRRN09"]]);
  check("zip_code", [["44a1000999", "44100"]]);
});

test("a pasted address leaves only the handle", () => check("handle", [
  ["ana.ugc", "ana.ugc"], ["@ana", "ana"], ["https://www.tiktok.com/@ana.ugc?lang=es", "ana.ugc"], ["instagram.com/ana/", "ana"],
  ["https://instagram.com/ana/reels/#top", "ana"], [" youtube.com/@ana/videos ", "ana"], ["a".repeat(40), "a".repeat(30)],
]));

test("Facebook has longer handles, and profiles that only have a number", () => {
  assert.equal(limits.handle("a".repeat(60), "facebook"), "a".repeat(50));
  assert.equal(limits.handle("https://www.facebook.com/profile.php?id=100012345"), "100012345");
});

test("long names are cut without splitting a character", () =>
  check("display_name", [["😀".repeat(81), "😀".repeat(80)]]));
