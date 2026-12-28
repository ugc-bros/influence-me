import { requireSession } from "@/lib/api";
import { completeRequest, videoKey } from "@/lib/video";
import { isVideo } from "@/lib/inspect-video";
import { assignedCreator, finishUpload, mediaResponse } from "@/app/api/storage/storage";

export function POST(request: Request) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const file = completeRequest.parse(await request.json());
    const campaign = await assignedCreator(db, file.assignmentId);
    const key = videoKey(campaign, file.assignmentId, file.uploadId);
    await finishUpload(`onset/staging/${campaign}/${file.assignmentId}/${file.uploadId}`, key, file, isVideo);
    return Response.json({ key });
  });
}
