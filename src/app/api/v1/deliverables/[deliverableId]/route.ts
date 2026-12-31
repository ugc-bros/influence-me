import { requireSession, route } from "@/lib/api";
import { type DeliverableContext, readDeliverable } from "@/lib/contracts";

export const GET = route(async (request, context: DeliverableContext) => {
  const { db } = await requireSession(request);
  return Response.json(await readDeliverable(db, (await context.params).deliverableId));
});
