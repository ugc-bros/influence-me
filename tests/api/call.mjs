import assert from "node:assert/strict";
import { ok } from "../local/helpers.mjs";

export const origin = process.env.ONSET_TEST_ORIGIN ?? "http://localhost:3000";
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

export const tokenOf = async (user) => (await ok(user.client.auth.getSession())).session.access_token;

/** Calls the running app as a user, or signed out with null. */
export async function call(user, path, { method = "GET", body, headers } = {}) {
  const response = await fetch(origin + path, {
    method, redirect: "error",
    headers: { ...headers, ...(user && { Authorization: "Bearer " + await tokenOf(user) }) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: response.status === 204 ? null : await response.json() };
}

export function refused(response, status, code) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.deepEqual(Object.keys(response.body), ["error"]);
  assert.equal(response.body.error.code, code);
  assert.ok(response.body.error.message);
}
