import { createClient } from "@aws-amplifygen3/backend-client-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let browserClient: ReturnType<typeof createClient<any>> | undefined;

export function isAmplifyBackendConfigured(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_URL &&
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
}

/**
 * Browser-safe AWS Amplify Gen 3 backend client.
 * Reads AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY inlined via next.config.ts.
 * Only call inside client effects or event handlers. Never call during server rendering.
 */
export function getAmplifyBrowserClient() {
  if (!isAmplifyBackendConfigured()) return null;
  if (!browserClient) {
    browserClient = createClient(
      process.env.AMPLIFY_BACKEND_URL!,
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    );
  }
  return browserClient;
}
