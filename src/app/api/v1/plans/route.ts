import { callServer, route } from "@/lib/api";

/** The Plans with their current version. Public: visitors compare prices before signing in. */
export const GET = route(async () => Response.json({ plans: await callServer("current_plans") }));
