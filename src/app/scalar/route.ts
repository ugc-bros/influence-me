import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The API reference. Only in development: a production build answers 404. */
export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const spec = await readFile(join(process.cwd(), "docs/api/openapi.yaml"), "utf8");
  return new Response(page(spec), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

// A new version needs its own integrity hash. Nothing is sent to Scalar.
const page = (spec: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Onset API</title>
  </head>
  <body>
    <div id="app"></div>
    <script
      src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.88.0/dist/browser/standalone.js"
      integrity="sha384-EqxZbpc6fWzLoOtNJjm24j61zNQ6Rx5036TDFn84mI+ScgpUOYBghjuYMGddOviy"
      crossorigin="anonymous"></script>
    <script>
      Scalar.createApiReference('#app', {
        content: ${JSON.stringify(spec).replaceAll("<", "\\u003c")},
        servers: [{ url: location.origin }],
        telemetry: false,
        hideClientButton: true,
        showDeveloperTools: 'never',
        agent: { disabled: true },
        mcp: { disabled: true },
      })
    </script>
  </body>
</html>
`;
