import { requireSession } from "@/lib/api";
import { uploadRequest } from "@/lib/video";
import { assignedCreator, mediaResponse, signUpload } from "@/app/api/storage/storage";

export function POST(request: Request) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const file = uploadRequest.parse(await request.json());
    const campaign = await assignedCreator(db, file.assignmentId);
    const uploadId = crypto.randomUUID();
    const uploadUrl = await signUpload(`onset/staging/${campaign}/${file.assignmentId}/${uploadId}`, file);
    return Response.json({ uploadId, uploadUrl });
  });
}
