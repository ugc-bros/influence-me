import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { createRemoteJWKSet, errors as jose, jwtVerify } from "jose";
import { z } from "zod";

const maxBody = 64 * 1024;

// Clients branch on code, which never changes. The message is for display.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const unauthenticated = () => new ApiError(401, "unauthenticated", "Inicia sesión para continuar.");
const invalidBody = () => new ApiError(400, "invalid_body", "El cuerpo de la petición no es válido.");

/** Wraps a route handler so every failure leaves with the common error body. */
export function route<Context>(handle: (request: Request, context: Context) => Promise<Response>) {
  return async (request: Request, context: Context) => {
    let response: Response;
    try {
      response = await handle(request, context);
    } catch (error) {
      let failure = error;
      if (!(failure instanceof ApiError)) {
        console.error("Internal error", request.method, new URL(request.url).pathname, error);
        failure = new ApiError(500, "internal", "Algo falló de nuestro lado. Intenta de nuevo.");
      }
      const { status, code, message } = failure as ApiError;
      response = Response.json({ error: { code, message } }, { status });
      if (status === 401) response.headers.set("WWW-Authenticate", "Bearer");
    }
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
}

/** Validates input. A bad field answers 400 with invalid_ and the name of the field. */
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value, { error: () => "Revisa los datos enviados." });
  if (result.success) return result.data;
  const { path, message } = result.error.issues[0];
  if (!path.length) throw invalidBody();
  throw new ApiError(400, `invalid_${String(path[0])}`, message);
}

/** The body as it arrived, which is what a signature covers. */
export async function readText(request: Request, limit = maxBody) {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  // Stop reading at the limit. Content-Length may be missing or wrong.
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > limit) {
      await reader?.cancel();
      throw invalidBody();
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}

export async function readBody<T extends z.ZodType>(request: Request, schema: T) {
  const text = await readText(request);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw invalidBody();
  }
  return parseInput(schema, value);
}

/** For readBody: a field of the wrong type makes the whole body invalid, instead of naming the field. */
export function wholeBody<T extends z.ZodType>(shape: T) {
  return z.custom<z.output<T>>((value) => shape.safeParse(value).success);
}

/** The columns to write: only the fields that arrived. An empty text erases what was there. */
export function changedColumns(input: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(input)
    .filter(([, value]) => value != null).map(([name, value]) => [name, value === "" ? null : value]));
}

function backend() {
  const url = process.env.AMPLIFY_BACKEND_URL?.replace(/\/+$/, "");
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("The Amplify backend is not configured.");
  return { url, key };
}

function noStore(signal?: AbortSignal) {
  return { fetch: ((input, init) => fetch(input, { ...init, cache: "no-store", ...(signal && { signal }) })) as typeof fetch };
}

function connect(token?: string, signal?: AbortSignal) {
  const { url, key } = backend();
  return createClient(url, key, { ...(token && { webTokenProvider: () => token }), global: noStore(signal) });
}

const awsCredentialsProvider = fromNodeProviderChain();

/** Where Stripe sends a person back. */
export const appOrigin = (request: Request) => process.env.ONSET_APP_ORIGIN ?? new URL(request.url).origin;

/** Skips row policies. Filter every query by the verified user, and never return this client's errors. */
export function serverDatabase() {
  return createClient(backend().url, { awsCredentialsProvider, global: noStore() });
}

/** Calls a database function that only the server may run, and returns its rows. */
export async function callServer<Row>(name: string, args?: Record<string, unknown>) {
  return serverData(await serverDatabase().rpc(name, args)) as Row[];
}

function bearer(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw unauthenticated();
  return token;
}

/** A per-request client keeps every read and write under the caller's RLS policies. */
export function userDatabase(request: Request) {
  return connect(bearer(request));
}

let keys: { url: string; resolve: ReturnType<typeof createRemoteJWKSet> } | undefined;

/** The user and session IDs of a token signed by this backend. */
async function verify(token: string) {
  const { url } = backend();
  if (keys?.url !== url) keys = { url, resolve: createRemoteJWKSet(new URL(`${url}/auth/jwks`)) };
  try {
    const { payload } = await jwtVerify(token, keys.resolve, {
      issuer: url, audience: url, requiredClaims: ["sub", "sid", "exp"],
    });
    return { userId: payload.sub!, sessionId: String(payload.sid) };
  } catch (error) {
    // Failing to fetch the keys is our fault, not a bad token.
    if (!(error instanceof jose.JOSEError) || error instanceof jose.JWKSTimeout ||
        error instanceof jose.JWKSInvalid || error.code === "ERR_JOSE_GENERIC") throw error;
    throw unauthenticated();
  }
}

/**
 * The verified caller of the request, with a database client that acts as them. The first
 * call of a new account creates its users row. Only the routes needed to accept the terms
 * set pendingTerms, which lets in someone who has not accepted them.
 */
export async function requireSession(request: Request, { pendingTerms = false } = {}) {
  const token = bearer(request);
  const { userId, sessionId } = await verify(token);
  const [state] = await callServer<SessionState | undefined>("open_session", { account_id: userId });
  if (state?.status !== "active") throw unauthenticated();
  const recentlyIdentified = state.is_admin && await trackAdminSession(userId, sessionId);
  if (state.terms_pending && !pendingTerms) {
    throw new ApiError(403, "terms_pending", "Acepta los términos para continuar.");
  }
  return { userId, isAdmin: state.is_admin, recentlyIdentified, db: connect(token) };
}

type SessionState = { status: string; terms_pending: boolean; is_admin: boolean };

/**
 * Like requireSession, for Admins only. With a permission, any of the Admin's Staff roles must
 * grant it. Sensitive actions also need a sign-in in the last 10 minutes.
 */
export async function requireAdmin(
  request: Request,
  { sensitive = false, permission }: { sensitive?: boolean; permission?: string } = {},
) {
  const session = await requireSession(request);
  if (!session.isAdmin) throw new ApiError(403, "not_admin", "Esta acción es solo para Admins.");
  if (permission && !await hasStaffPermission(session.userId, permission)) {
    throw new ApiError(403, "permission_required", "Tu rol no permite esta acción.");
  }
  if (sensitive && !session.recentlyIdentified) {
    throw new ApiError(403, "identification_required", "Vuelve a identificarte para continuar.");
  }
  return session;
}

/** Whether any Staff role of the Admin grants the permission. */
async function hasStaffPermission(userId: string, permission: string) {
  const roles = serverData(await serverDatabase().from("staff_member_roles")
    .select("role_id").eq("staff_user_id", userId)) as { role_id: string }[] | null;
  if (!roles?.length) return false;
  const granted = serverData(await serverDatabase().from("staff_role_permissions")
    .select("permission_key").in("role_id", roles.map(({ role_id }) => role_id))
    .eq("permission_key", permission)) as { permission_key: string }[] | null;
  return (granted?.length ?? 0) > 0;
}

/** Records the use of an Admin session, or ends it after 30 idle minutes or 8 hours. */
async function trackAdminSession(userId: string, sessionId: string): Promise<boolean> {
  const record = async (startedAt?: string) => (await callServer<{ outcome: string; recently_identified: boolean }>(
    "use_admin_session",
    { account_id: userId, auth_session_id: sessionId, ...(startedAt && { auth_started_at: startedAt }) },
  ))[0];
  let used = await record();
  if (used.outcome === "active") return used.recently_identified;

  const session = await findAuthSession(userId, sessionId);
  // Signed out in Amplify Auth, which still leaves the token valid for minutes.
  if (!session?.createdAt) throw unauthenticated();
  if (used.outcome === "unknown") used = await record(session.createdAt);
  if (used.outcome === "active") return used.recently_identified;

  // This also stops the browser from reading the database with the ended session.
  const { error } = await authAdmin().revokeSession({ token: session.token });
  if (error) console.error("Could not revoke an expired Admin session", error.code);
  throw unauthenticated();
}

const authAdmin = () => createServerAdmin({ baseUrl: `${backend().url}/auth`, awsCredentialsProvider });

async function findAuthSession(userId: string, sessionId: string) {
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await authAdmin().listUserSessions({ userId, limit, offset });
    if (error) throw new Error(`Could not list sessions: ${error.code} ${error.message}`);
    const found = data.sessions.find((session) => session.id === sessionId);
    if (found || data.sessions.length < limit) return found;
  }
}

/** Returns the data of a query. The backend refuses a token whose session has ended. */
export function queryData<T>(result: { data: T; error: { code?: string; message: string } | null }) {
  if (result.error?.code === "invalid_credential") throw unauthenticated();
  return serverData(result);
}

/** Like queryData for serverDatabase, where a refused credential is ours and not the caller's. */
export function serverData<T>(result: { data: T; error: { code?: string; message: string } | null }) {
  if (result.error) throw new Error(`Query failed: ${result.error.code} ${result.error.message}`);
  return result.data;
}

/** Whether Postgres answers a signed-out read of the public catalog in time. */
export async function databaseIsUp() {
  try {
    const { error } = await connect(undefined, AbortSignal.timeout(2000))
      .from("creator_profiles").select("id").limit(1);
    return !error;
  } catch {
    return false;
  }
}
