"use client";

import { getAmplifyBrowserClient } from "./amplify-client";

/** Calls this app's API as the signed-in user. A failure has the code of the error body. */
export async function callApi<T>(path: string, body?: object): Promise<{ data: T; code?: undefined } | { data?: undefined; code: string }> {
  const session = await getAmplifyBrowserClient()?.auth.getSession();
  const token = session?.data.session?.access_token;
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) },
    cache: "no-store",
  });
  const value = await response.json();
  return response.ok ? { data: value } : { code: String(value?.error?.code ?? "internal") };
}
