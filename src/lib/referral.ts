// A referral link is often opened before signing in, which leaves this page.
// The code waits in this tab until the brand is created.

const key = "onset-referral";

export function rememberReferral(code: string) {
  try {
    if (code) sessionStorage.setItem(key, code);
    else sessionStorage.removeItem(key);
  } catch {
    // Without storage, the code can still be typed.
  }
}

export function rememberedReferral() {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
