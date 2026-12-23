import { databaseIsUp } from "@/lib/api";

export async function GET() {
  const up = await databaseIsUp();
  return Response.json(
    up ? { status: "ok", database: "up" } : { status: "unavailable", database: "down" },
    { status: up ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
