import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
probe.close();
await once(probe, "close");

const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  stdio: "inherit",
  env: {
    PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: "1", AWS_EC2_METADATA_DISABLED: "true",
    AMPLIFY_BACKEND_URL: "", AMPLIFY_BACKEND_PUBLISHABLE_KEY: "",
    BEDROCK_REGION: "", BUCKET_NAME: "", BUCKET_REGION: "",
  },
});
const origin = "http://127.0.0.1:" + port;
async function check(path, status, pattern, params) {
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(10000), ...params });
  assert.equal(response.status, status, path);
  const body = await response.text();
  if (pattern) assert.match(body, pattern, path);
  assert.doesNotMatch(body, /\u2014|&mdash;|&#8212;/i, path);
  console.log("OK", status, path);
  return body;
}
async function redirects(path, target) {
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 307, path);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, target, path);
  console.log("OK", 307, path, "->", target);
}
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (app.exitCode !== null) throw new Error("Next.js exited before startup.");
    if (await fetch(origin + "/onset.svg").then((r) => r.ok, () => false)) break;
    await delay(100);
  }
  const home = await check("/", 200, /Onset/);
  for (const href of ["/demo/brand", "/demo/creator", "/creators", "/app/brand/campaigns/new", "/login"]) {
    assert.ok(home.includes(`href="${href}"`), "Missing landing link to " + href);
  }
  for (const id of ["campaign", "how-it-works", "pricing", "rates", "cycle"]) {
    assert.ok(home.includes(`href="#${id}"`) && home.includes(`id="${id}"`), "Missing section " + id);
  }
  assert.match(home, /<title>Onset<\/title>/);
  assert.match(home, /Illustrative data/);
  assert.doesNotMatch(home, /(?:Pause|Resume) (?:brand|campaign) animation/);
  assert.doesNotMatch(home, /href="\/(?:brand|deliverables)(?:["\/])/);
  assert.match(home, /Video views in 30 days/);
  assert.match(home, /Paid to creators/);
  assert.match(home, /Videos published/);
  assert.match(home, /Campaign steps/);
  assert.match(home, /Billing period/);
  assert.doesNotMatch(home, /months free|month avg\.|Regular price|Up to \$75 off|2 mo free/);
  assert.match(home, /Plan currency/);
  assert.match(home, /No charges in this demo/);
  assert.doesNotMatch(home, /<select\b/);
  assert.match(home, /role="combobox"/);
  const pricing = home.split('id="pricing"')[1].split("</section>")[0].replace(/<[^>]+>/g, "");
  for (const [plan, price] of [["Basic", 19], ["Growth", 49], ["Scale", 119]]) {
    assert.ok(home.includes("Estimate costs for " + plan) && pricing.includes("$" + price + " USD / month"));
  }
  assert.doesNotMatch(home, /Meet the creators|creator-stills/);
  for (const [country, expected] of [["MX", "MXN"], ["BR", "BRL"], ["FR", "EUR"], ["US", "USD"]]) {
    const page = await check("/", 200, null, { headers: { "CloudFront-Viewer-Country": country } });
    assert.match(page, new RegExp('id="plan-currency"[^>]*><span>' + expected + '</span>'));
  }
  const preferred = await check("/", 200, null, {
    headers: { "CloudFront-Viewer-Country": "MX", cookie: "onset-currency=GBP" },
  });
  assert.match(preferred, /id="plan-currency"[^>]*><span>GBP<\/span>/);
  const logo = await check("/onset.svg", 200, /<title>Onset<\/title>/);
  assert.match(logo, /#2948E8/);
  const font = await fetch(origin + "/fonts/geist-latin.woff2");
  assert.equal(font.status, 200);
  assert.equal(Buffer.from(await font.arrayBuffer()).subarray(0, 4).toString(), "wOF2");
  const catalog = await check("/creators", 200, /Daniela R\./);
  assert.equal(new Set(catalog.match(/href="\/creator\/[^"]+"/g)).size, 4);
  // The old Brand Studio and text reviewer pages moved into the Brand Hub.
  await redirects("/brand", "/app/brand/campaigns/new");
  await redirects("/brand/campaigns", "/app/brand/campaigns");
  await redirects("/brand/campaigns/00000000-0000-4000-8000-000000000000", "/app/brand/campaigns/00000000-0000-4000-8000-000000000000");
  await redirects("/deliverables", "/demo/brand");
  await check("/app/brand", 200, /things for today/);
  await check("/app/brand/reviews", 200, /Only what needs a person lands here/);
  await check("/app/brand/campaigns", 200, /Running campaigns/);
  await check("/app/brand/campaigns/cmp-orbit-ugc", 200, /App Walkthrough/);
  await check("/app/brand/campaigns/new", 200, /What do you want to promote/);
  await check("/app/brand/creators", 200, /8 vetted/);
  await check("/app/brand/contracts", 200, /Contracts/);
  await check("/app/creator/contracts", 200, /Contracts/);
  await check("/app/brand/calendar", 200, /from Filming to Published/);
  await check("/app/brand/results", 200, /Share report/);
  await check("/app/brand/payouts", 200, /Object with a reason/);
  await check("/app/brand/settings", 200, /Brand profile/);
  assert.doesNotMatch(await check("/admin/refunds", 200), /Read-only/);
  await check("/report/orbit-notes", 200, /View only/);
  await check("/login", 200, /Try as creator/);
  await redirects("/creator-profile", "/onboarding");
  await check("/onboarding?role=creator", 200, /How do you want to use Onset Studio/);
  await check("/brand-profile", 200, /Brand accounts are not available in this demo/);
  await check("/onboarding", 200, /Paid ad creatives/);
  await redirects("/brand-onboarding", "/onboarding");
  await check("/demo/brand", 200, /Approve revision/);
  await check("/demo/creator", 200, /Submit revision for review/);
  for (const v of [1, 2]) {
    const response = await fetch(origin + "/demo/orbit-v" + v + ".mp4", { headers: { Range: "bytes=0-15" } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-type"), "video/mp4");
    assert.equal((await response.arrayBuffer()).byteLength, 16);
  }
  await check("/creator/mariana-fit", 200, /Fintech/);
  await check("/creator/not-a-creator", 404);
  await check("/api/ai/brief", 200, /"source":"demo-simulator"/, {
    method: "POST", body: JSON.stringify({ productUrl: "https://orbit-notes.example" }),
  });
  await check("/api/ai/review", 200, /"source":"demo-simulator"/, {
    method: "POST", body: JSON.stringify({ transcript: "Orbit Notes. #Ad" }),
  });
  await check("/api/ai/review/video", 401, null, { method: "POST", body: "{}" });
  await check("/api/storage/presign", 401, null, { method: "POST", body: "{}" });
  await check("/api/storage/videos/00000000-0000-4000-8000-000000000000", 401);
  await check("/health", 503, /"database":"down"/);
  await check("/scalar", 404);
  await check("/api/v1/brands/00000000-0000-4000-8000-000000000000", 401, /"code":"unauthenticated"/);
} finally {
  if (app.exitCode === null) {
    app.kill("SIGTERM");
    await once(app, "exit");
  }
}
