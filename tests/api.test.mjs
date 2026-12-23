import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { z } from "zod";
import {
  ApiError, databaseIsUp, parseInput, queryData, readBody, requireSession, route, textField,
} from "../src/lib/api.ts";

const url = "https://backend.example";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const stranger = await generateKeyPair("ES256");
const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "ES256" };
let keysStatus;
let rest;

beforeEach(() => {
  process.env.AMPLIFY_BACKEND_URL = url;
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
  keysStatus = 200;
  rest = () => Response.json([]);
  mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    assert.equal(new URL(request.url).origin, url, "tests never leave the fake backend");
    if (request.url.endsWith("/auth/jwks")) return Response.json({ keys: [jwk] }, { status: keysStatus });
    return rest(request);
  });
});

function sign({ key = privateKey, issuer = url, audience = url, expires = "5m" } = {}) {
  return new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: "test" }).setSubject("user-1")
    .setIssuer(issuer).setAudience(audience).setExpirationTime(expires).sign(key);
}
const call = (token, init) => new Request("https://app.example/v1/test", {
  ...init, headers: token ? { Authorization: "Bearer " + token } : {},
});
const post = (body) => call(null, { method: "POST", body });
const code = (status, value) => (error) => error instanceof ApiError && error.status === status && error.code === value;

test("errors share one body and hide unexpected causes", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const fail = (error) => route(async () => { throw error; })(call(), {});
  const known = await fail(new ApiError(409, "username_taken", "Ocupado."));
  assert.equal(known.status, 409);
  assert.deepEqual(await known.json(), { error: { code: "username_taken", message: "Ocupado." } });
  assert.equal(log.mock.callCount(), 0);
  const unknown = await fail(new Error("secret detail"));
  assert.equal(unknown.status, 500);
  const body = await unknown.json();
  assert.equal(body.error.code, "internal");
  assert.doesNotMatch(JSON.stringify(body), /secret/);
  assert.equal(log.mock.callCount(), 1);
  const empty = await route(async () => new Response(null, { status: 204 }))(call(), {});
  assert.equal(empty.status, 204);
  assert.equal(empty.headers.get("cache-control"), "private, no-store");
});

test("input errors name the first field that fails", async () => {
  const schema = z.object({ name: textField(5, "Nombre no válido."), count: z.number().nullish() });
  assert.deepEqual(await readBody(post('{"name":"  Jose\u0301 ","extra":1}'), schema), { name: "José" });
  for (const name of ["", "   ", "abcdef", "a\0b", 7, null, undefined]) {
    assert.throws(() => parseInput(schema, { name }), code(400, "invalid_name"));
  }
  assert.throws(() => parseInput(schema, { name: "a", count: "x" }), code(400, "invalid_count"));
  for (const body of [undefined, "", "{", "[]", "null", JSON.stringify({ name: "x".repeat(70000) })]) {
    await assert.rejects(readBody(post(body), schema), code(400, "invalid_body"));
  }
});

test("a session needs a live token signed for this backend", async () => {
  const token = await sign();
  const { userId, db } = await requireSession(call(token));
  assert.equal(userId, "user-1");
  let sent;
  rest = (request) => { sent = request.headers; return Response.json([]); };
  assert.deepEqual(queryData(await db.from("brands").select("id")), []);
  assert.equal(sent.get("authorization"), "Bearer " + token, "queries run as the caller");

  const bad = [null, "garbage", await sign({ key: stranger.privateKey }), await sign({ expires: "-1m" }),
    await sign({ issuer: "https://other.example" }), await sign({ audience: "https://other.example" })];
  for (const token of bad) await assert.rejects(requireSession(call(token)), code(401, "unauthenticated"));
  const refused = await route(async (request) => { await requireSession(request); })(call(), {});
  assert.equal(refused.headers.get("www-authenticate"), "Bearer");
});

test("an unreachable key set is an internal error, not a signed-out user", async () => {
  process.env.AMPLIFY_BACKEND_URL = url + "/"; // a trailing slash is the same backend
  await requireSession(call(await sign()));
  process.env.AMPLIFY_BACKEND_URL = url + "/unreachable";
  keysStatus = 503;
  await assert.rejects(requireSession(call(await sign())), (error) => !(error instanceof ApiError));
});

test("query errors separate an ended session from a failure", () => {
  assert.equal(queryData({ data: null, error: null }), null);
  const failed = (value) => () => queryData({ data: null, error: { code: value, message: "x" } });
  assert.throws(failed("invalid_credential"), code(401, "unauthenticated"));
  assert.throws(failed("42501"), (error) => !(error instanceof ApiError));
});

test("health follows the database", async () => {
  assert.equal(await databaseIsUp(), true);
  rest = () => Response.json({ code: "57P03", message: "down" }, { status: 500 });
  assert.equal(await databaseIsUp(), false);
  delete process.env.AMPLIFY_BACKEND_URL;
  assert.equal(await databaseIsUp(), false);
});
