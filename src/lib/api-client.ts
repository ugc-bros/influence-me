"use client";

import type { Me } from "./account-type";
import { getAmplifyBrowserClient } from "./amplify-client";

/** Calls this app's API as the signed-in user. A failure has the code of the error body. */
export async function callApi<T>(
  path: string, body?: object, method = body ? "POST" : "GET",
): Promise<{ data: T; code?: undefined } | { data?: undefined; code: string }> {
  const session = await getAmplifyBrowserClient()?.auth.getSession();
  const token = session?.data.session?.access_token;
  const response = await fetch(path, {
    method,
    body: body && JSON.stringify(body),
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) },
    cache: "no-store",
  });
  const value = response.status === 204 ? null : await response.json();
  return response.ok ? { data: value } : { code: String(value?.error?.code ?? "internal") };
}

/** For fetchQuery: callers at the same time share one request, and a later one reads again. */
export const meQuery = (userId: string) => ({
  queryKey: ["me", userId],
  queryFn: () => callApi<Me>("/api/v1/me"),
  staleTime: 0,
});
