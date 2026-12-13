import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";

function local(...args) {
  return JSON.parse(execFileSync("aws", ["amplifygen3", "local", ...args, "--output", "json"],
    { encoding: "utf8", env: { ...process.env, AWS_PAGER: "" } })).data;
}

// Always resolve the current project's local stack. Never use hosted env vars.
const { endpoint, publishable_key: key } = local("status");
assert.match(endpoint, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.equal(key, "hpk_v1.local");
const makeClient = () => createClient(endpoint, key);
const anon = makeClient();

async function ok(request) {
  const { error, data } = await request;
  assert.equal(error, null, error?.message);
  return data;
}

async function register() {
  const client = makeClient();
  const login = { email: `test-${randomUUID()}@example.com`, password: randomUUID() };
  await ok(client.auth.signUp.email({ ...login, name: "Local brand" }));
  await ok(client.auth.signOut());
  await ok(client.auth.signIn.email(login));
  const { session } = await ok(client.auth.getSession());
  assert.equal(session.user.email, login.email);
  return { client, id: session.user.id };
}

export { local, anon, ok, register };
