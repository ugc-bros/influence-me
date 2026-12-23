import { createClient } from "@aws-amplifygen3/backend-client-js";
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

export async function readBody<T extends z.ZodType>(request: Request, schema: T) {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  let value: unknown;
  // Stop reading at the limit. Content-Length may be missing or wrong.
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > maxBody) {
      await reader?.cancel();
      throw invalidBody();
    }
    text += decoder.decode(part.value, { stream: true });
  }
  try {
    value = JSON.parse(text + decoder.decode());
  } catch {
    throw invalidBody();
  }
  return parseInput(schema, value);
}

/** Trimmed text with composed accents. Postgres cannot store the null character. */
export function textField(max: number, message: string) {
  return z.string(message).transform((s) => s.trim().normalize("NFC"))
    .refine((s) => s !== "" && [...s].length <= max && !s.includes("\0"), message);
}

function backend() {
  const url = process.env.AMPLIFY_BACKEND_URL?.replace(/\/+$/, "");
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("The Amplify backend is not configured.");
  return { url, key };
}

function connect(token?: string, signal?: AbortSignal) {
  const { url, key } = backend();
  return createClient(url, key, {
    ...(token && { webTokenProvider: () => token }),
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", ...(signal && { signal }) }) },
  });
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

/** The verified caller of the request, with a database client that acts as them. */
export async function requireSession(request: Request) {
  const token = bearer(request);
  const { url } = backend();
  if (keys?.url !== url) keys = { url, resolve: createRemoteJWKSet(new URL(`${url}/auth/jwks`)) };
  try {
    const { payload } = await jwtVerify(token, keys.resolve, {
      issuer: url, audience: url, requiredClaims: ["sub", "exp"],
    });
    return { userId: payload.sub!, db: connect(token) };
  } catch (error) {
    // Failing to fetch the keys is our fault, not a bad token.
    if (!(error instanceof jose.JOSEError) || error instanceof jose.JWKSTimeout ||
        error instanceof jose.JWKSInvalid || error.code === "ERR_JOSE_GENERIC") throw error;
    throw unauthenticated();
  }
}

/** Returns the data of a query. The backend refuses a token whose session has ended. */
export function queryData<T>(result: { data: T; error: { code?: string; message: string } | null }) {
  if (!result.error) return result.data;
  if (result.error.code === "invalid_credential") throw unauthenticated();
  throw new Error(`Query failed: ${result.error.code} ${result.error.message}`);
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
