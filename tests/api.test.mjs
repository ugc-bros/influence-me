import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { z } from "zod";
import {
  ApiError, databaseIsUp, parseInput, queryData, readBody, requireAdmin, requireSession, route,
} from "../src/lib/api.ts";
import { textField } from "../src/lib/text-field.ts";
import { clientIp } from "../src/lib/client-ip.ts";

const url = "https://backend.example";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const stranger = await generateKeyPair("ES256");
const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "ES256" };
let keysStatus;
let rest;
let state; // what open_session answers
let adminUse; // the answers of use_admin_session, in order
let sessions; // the live sessions in Amplify Auth
let sent;

beforeEach(() => {
  process.env.AMPLIFY_BACKEND_URL = url;
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
  Object.assign(process.env, { AWS_REGION: "us-east-1", AWS_ACCESS_KEY_ID: "test", AWS_SECRET_ACCESS_KEY: "test" });
  state = [{ status: "active", terms_pending: false, is_admin: false }];
  adminUse = [];
  sessions = [{ id: "session-1", token: "secret-1", userId: "user-1", createdAt: "2026-12-24T10:00:00.000Z" }];
  sent = [];
  keysStatus = 200;
  rest = () => Response.json([]);
  mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    assert.equal(new URL(request.url).origin, url, "tests never leave the fake backend");
    if (request.url.endsWith("/auth/jwks")) return Response.json({ keys: [jwk] }, { status: keysStatus });
    const { pathname } = new URL(request.url);
    const signed = /^AWS4-HMAC-SHA256 /.test(request.headers.get("authorization") ?? "");
    if (signed) sent.push([pathname.split("/").at(-1), request.method === "POST" ? await request.clone().json() : null]);
    if (state === "refused") return Response.json({ code: "invalid_credential", message: "x" }, { status: 401 });
    if (pathname.endsWith("/rpc/open_session")) return Response.json(signed ? state : [], { status: signed ? 200 : 403 });
    if (pathname.endsWith("/rpc/use_admin_session")) return Response.json([adminUse.shift()]);
    if (signed && pathname.includes("/auth/")) {
      return Response.json(request.method === "GET" ? { sessions, total: sessions.length } : { success: true });
    }
    return rest(request);
  });
});

function sign({ key = privateKey, issuer = url, audience = url, expires = "5m", claims = { sid: "session-1" } } = {}) {
  return new SignJWT(claims).setProtectedHeader({ alg: "ES256", kid: "test" }).setSubject("user-1")
    .setIssuer(issuer).setAudience(audience).setExpirationTime(expires).sign(key);
}
const call = (token, init) => new Request("https://app.example/api/v1/test", {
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
  let headers;
  rest = (request) => { headers = request.headers; return Response.json([]); };
  assert.deepEqual(queryData(await db.from("brands").select("id")), []);
  assert.equal(headers.get("authorization"), "Bearer " + token, "queries run as the caller");

  const bad = [null, "garbage", await sign({ key: stranger.privateKey }), await sign({ expires: "-1m" }),
    await sign({ issuer: "https://other.example" }), await sign({ audience: "https://other.example" }), await sign({ claims: {} })];
  for (const token of bad) await assert.rejects(requireSession(call(token)), code(401, "unauthenticated"));
  const refused = await route(async (request) => { await requireSession(request); })(call(), {});
  assert.equal(refused.headers.get("www-authenticate"), "Bearer");
});

test("a session is refused by the state of its account", async () => {
  const request = call(await sign());
  assert.equal((await requireSession(request)).isAdmin, false);
  assert.deepEqual(sent, [["open_session", { account_id: "user-1" }]]);
  for (const answer of [[], [{ status: "suspended" }], [{ status: "deleted" }]]) {
    state = answer;
    await assert.rejects(requireSession(request, { pendingTerms: true }), code(401, "unauthenticated"));
  }
  state = [{ status: "active", terms_pending: true, is_admin: false }];
  await assert.rejects(requireSession(request), code(403, "terms_pending"));
  assert.equal((await requireSession(request, { pendingTerms: true })).userId, "user-1");
  state = [{ status: "active", terms_pending: false, is_admin: false }];
  await assert.rejects(requireAdmin(request), code(403, "not_admin"));
  state = "refused"; // the server's own signature, which is not the caller's fault
  await assert.rejects(requireSession(request), (error) => !(error instanceof ApiError));
});

test("an Admin session starts from Amplify Auth and ends there", async () => {
  const request = call(await sign());
  const names = () => sent.splice(0).map(([name]) => name).filter((name) => name !== "open_session");
  state = [{ status: "active", terms_pending: false, is_admin: true }];
  const active = { outcome: "active", recently_identified: true }, unknown = { outcome: "unknown", recently_identified: false };
  const expired = { outcome: "expired", recently_identified: false };

  adminUse = [unknown, active];
  assert.equal((await requireAdmin(request, { sensitive: true })).recentlyIdentified, true);
  const starts = sent.filter(([name]) => name === "use_admin_session").map(([, body]) => body.auth_started_at);
  assert.deepEqual(starts, [undefined, "2026-12-24T10:00:00.000Z"]);
  names();

  adminUse = [{ ...active, recently_identified: false }, { ...active, recently_identified: false }];
  await requireAdmin(request);
  await assert.rejects(requireAdmin(request, { sensitive: true }), code(403, "identification_required"));
  assert.deepEqual(names(), ["use_admin_session", "use_admin_session"]);

  for (const answers of [[expired], [unknown, expired]]) {
    adminUse = [...answers];
    await assert.rejects(requireSession(request, { pendingTerms: true }), code(401, "unauthenticated"));
    assert.ok(sent.some(([, body]) => Object.values(body ?? {}).includes("secret-1")), "the session is revoked");
    names();
  }
  sessions = [];
  adminUse = [unknown];
  await assert.rejects(requireSession(request), code(401, "unauthenticated"));
});

test("the caller's address comes from the nearest proxy", () => {
  const ip = (headers) => clientIp(new Headers(headers));
  assert.equal(ip({ "x-forwarded-for": "198.51.100.1, 203.0.113.7" }), "203.0.113.7");
  assert.equal(ip({ "x-forwarded-for": "198.51.100.1", "cloudfront-viewer-address": "203.0.113.7:46532" }), "203.0.113.7");
  assert.equal(ip({ "cloudfront-viewer-address": "2001:db8::7:46532" }), "2001:db8::7");
  assert.equal(ip({ "x-forwarded-for": "::1" }), "::1");
  for (const headers of [{}, { "x-forwarded-for": "unknown" }]) assert.throws(() => ip(headers));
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
