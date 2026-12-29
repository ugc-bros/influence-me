import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import pg from "pg";

function local(...args) {
  return JSON.parse(execFileSync("aws", ["amplifygen3", "local", ...args, "--output", "json"],
    { encoding: "utf8", env: { ...process.env, AWS_PAGER: "" } })).data;
}

// Always resolve the current project's local stack. Never use hosted env vars.
const { endpoint, publishable_key: key, mail, db_url } = local("status");
assert.match(endpoint, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.equal(key, "hpk_v1.local");
assert.match(mail.ui, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const database = new URL(db_url);
assert.match(database.hostname, /^(localhost|127\.0\.0\.1)$/);
const connection = {
  host: database.hostname, port: Number(database.port), user: decodeURIComponent(database.username),
  database: database.pathname.slice(1), password: readFileSync(".secrets/db_password", "utf8").trim(),
  types: { getTypeParser: () => (value) => value }, // Every value stays as the text that Postgres sends.
};

/**
 * Runs SQL on the local database as its administrator, who skips row policies.
 * Returns the rows of the last statement that has any. It connects directly because `aws` takes
 * almost a second of CPU per query, and each time anew so that no transaction is left open.
 */
async function sql(statement) {
  const client = new pg.Client(connection);
  await client.connect();
  try {
    const results = [await client.query(statement)].flat();
    return results.findLast((result) => result.fields.length)?.rows ?? [];
  } finally {
    await client.end();
  }
}

const makeClient = () => createClient(endpoint, key);
const anon = makeClient();
const authAdmin = createServerAdmin({ baseUrl: endpoint + "/auth" });

async function ok(request) {
  const { error, data } = await request;
  assert.equal(error, null, error?.message);
  return data;
}

/** The sign-in code of the only email sent to this address. */
async function readCode(email) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const { messages } = await (await fetch(`${mail.ui}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    const code = messages[0]?.Snippet.match(/\b\d{6}\b/)?.[0];
    if (code) return code;
    await delay(100);
  }
  throw new Error("No code arrived at " + email);
}

/** Signs in with a code sent by email. The first time creates the account. */
async function signIn(email) {
  const client = makeClient();
  await ok(client.auth.emailOtp.sendVerificationOtp({ email }));
  await ok(client.auth.signIn.emailOtp({ email, otp: await readCode(email) }));
  // The next sign-in must not find this code.
  await fetch(`${mail.ui}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`, { method: "DELETE" });
  const { session } = await ok(client.auth.getSession());
  assert.equal(session.user.email, email);
  return { client, id: session.user.id, email };
}

/** Creates an account that has accepted the current terms, or one with nothing done yet. */
async function register({ terms = true } = {}) {
  const user = await signIn(`test-${randomUUID()}@example.com`);
  if (terms) {
    await sql(`do $$ begin
      perform open_session('${user.id}');
      perform accept_terms('${user.id}', (select id::text from current_terms()), '127.0.0.1', 'test');
    end $$`);
  }
  return user;
}

export { endpoint, key, authAdmin, local, sql, anon, ok, makeClient, register, signIn };
