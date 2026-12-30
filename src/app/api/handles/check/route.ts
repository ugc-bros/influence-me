import { NextResponse } from "next/server";
import { readHandleAvailability } from "@/lib/creator-catalog";

const HANDLE_PATTERN = /^[a-z0-9_-]{3,32}$/;

const RESERVED_HANDLES = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "billing",
  "brand",
  "brands",
  "creator",
  "creators",
  "dashboard",
  "demo",
  "deliverables",
  "for-creators",
  "health",
  "help",
  "inbox",
  "login",
  "onboarding",
  "onset",
  "pricing",
  "privacy",
  "settings",
  "signup",
  "studio",
  "support",
  "terms",
  "v1",
  "www",
]);

function buildSuggestions(base: string): string[] {
  const root =
    base
      .replace(/[-_](ugc|studio|mx)$/i, "")
      .slice(0, 24)
      .replace(/[-_]+$/, "") || "creator";
  return [`${root}-studio`, `${root}-mx`, `${root}-26`].filter(
    (candidate) => candidate !== base && HANDLE_PATTERN.test(candidate),
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = (searchParams.get("handle") ?? "").trim().toLowerCase();

  if (!HANDLE_PATTERN.test(raw)) {
    return NextResponse.json({
      handle: raw,
      available: false,
      reason: "invalid",
      source: "validation",
      suggestions: [],
    });
  }

  if (RESERVED_HANDLES.has(raw)) {
    return NextResponse.json({
      handle: raw,
      available: false,
      reason: "reserved",
      source: "validation",
      suggestions: buildSuggestions(raw),
    });
  }

  // Checks creators.username in Amplify PostgreSQL, or the demo catalog locally.
  const availability = await readHandleAvailability(raw);
  if (availability.source === "error") {
    return NextResponse.json({
      handle: raw,
      available: true,
      reason: "unchecked",
      source: "fallback",
      suggestions: [],
    });
  }

  const taken = availability.taken;

  return NextResponse.json({
    handle: raw,
    available: !taken,
    reason: taken ? "taken" : "available",
    source: availability.source,
    suggestions: taken ? buildSuggestions(raw) : [],
  });
}
