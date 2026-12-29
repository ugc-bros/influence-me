import assert from "node:assert/strict";
import { test } from "node:test";
import { roleToSave, typesOf, workspacePath } from "../src/lib/account-type.ts";

const me = { display_name: "Ana", is_creator: false, brands: [] };
const owned = { id: "1", name: "Café", role: "owner" };
const joined = { id: "2", name: "Té", role: "member" };

test("the profiles of an account say what it is", () => {
  assert.deepEqual(typesOf(me), []);
  assert.deepEqual(typesOf({ ...me, is_creator: true }), ["creator"]);
  assert.deepEqual(typesOf({ ...me, brands: [owned] }), ["brand"]);
  assert.deepEqual(typesOf({ ...me, brands: [joined] }), ["brand"]);
  assert.deepEqual(typesOf({ ...me, is_creator: true, brands: [owned] }), ["creator", "brand"]);
});

test("the stored role changes only when it contradicts the account", () => {
  assert.equal(roleToSave(["creator"], null), "creator");
  assert.equal(roleToSave(["creator"], "brand"), "creator");
  assert.equal(roleToSave(["brand"], "creator"), "brand");
  assert.equal(roleToSave(["brand"], "brand"), undefined);
  assert.equal(roleToSave(["creator", "brand"], "brand"), undefined);
  assert.equal(roleToSave([], "brand"), undefined);
  assert.equal(roleToSave([], null), undefined);
});

test("an account opens its own workspace, or chooses a type first", () => {
  assert.equal(workspacePath(["creator"]), "/app/creator");
  assert.equal(workspacePath(["brand"]), "/app/brand");
  assert.equal(workspacePath([]), "/login");
});
