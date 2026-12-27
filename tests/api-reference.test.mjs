import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { GET } from "../src/app/scalar/route.ts";

const spec = readFileSync("docs/api/openapi.yaml", "utf8");
// The screens' own routes and the reference itself. Any other route belongs in the reference.
const outside = /^\/(api\/(ai|handles|storage)\/|scalar$)/;

/** "GET /path" for each handler that a route file exports. */
const routes = globSync("src/app/**/route.ts").flatMap((file) => {
  const path = file.replaceAll("\\", "/").replace(/^src\/app|\/route\.ts$/g, "").replace(/\[(\w+)\]/g, "{$1}");
  const methods = [...readFileSync(file, "utf8").matchAll(/^export (?:const|(?:async )?function) (GET|POST|PUT|PATCH|DELETE)\b/gm)];
  assert.ok(methods.length, `${file} exports no handler this test can read`);
  return methods.map(([, method]) => `${method} ${path}`);
}).filter((route) => !outside.test(route.split(" ")[1])).sort();

test("the OpenAPI description has the routes of the app", () => {
  let path;
  const described = [];
  for (const line of spec.split("\ncomponents:")[0].split("\n")) {
    path = line.match(/^ {2}(\/\S*):$/)?.[1] ?? path;
    const method = line.match(/^ {4}(get|post|put|patch|delete):$/)?.[1];
    if (method) described.push(`${method.toUpperCase()} ${path}`);
  }
  assert.ok(routes.includes("GET /api/v1/brands/{brandId}"));
  assert.deepEqual(described.sort(), routes);
});

test("the endpoint map marks the routes of the app as done", () => {
  const done = readFileSync("docs/api/endpoints.md", "utf8").split("\n").filter((line) => /^\| `[A-Z]+` ✅ /.test(line))
    .flatMap((line) => {
      const [, method, paths] = line.split("|");
      return [...paths.matchAll(/`([^`]+)`/g)].map(([, path]) => `${method.match(/[A-Z]+/)[0]} ${path}`);
    });
  assert.deepEqual(done.sort(), routes);
});

test("every reference inside the OpenAPI description exists", () => {
  const components = spec.split("\ncomponents:")[1];
  for (const [, group, name] of spec.matchAll(/#\/components\/(\w+)\/(\w+)/g)) {
    const section = components.split(`\n  ${group}:\n`)[1]?.split(/\n {2}\w+:\n/)[0] ?? "";
    assert.match(`\n${section}`, new RegExp(`\\n    ${name}:`), `${group}/${name}`);
  }
});

test("the reference is served only in development", async (t) => {
  const { NODE_ENV } = process.env;
  t.after(() => { if (NODE_ENV === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = NODE_ENV; });
  process.env.NODE_ENV = "production";
  assert.equal((await GET()).status, 404);
  process.env.NODE_ENV = "development";
  const response = await GET();
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.equal(JSON.parse(page.match(/^ +content: (".*"),$/m)[1]), spec);
});
