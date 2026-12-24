import { createHash } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { requireSession } from "@/lib/api";
import { completeRequest, videoKey } from "@/lib/video";
import { isVideo } from "@/lib/inspect-video";
import { assignedCreator, MediaError, mediaResponse, privateBucket } from "@/app/api/storage/storage";

export function POST(request: Request) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const file = completeRequest.parse(await request.json());
    const campaign = await assignedCreator(db, file.assignmentId);
    const { bucket, s3 } = privateBucket();
    const staged = await s3.send(new GetObjectCommand({
      Bucket: bucket, Key: `onset/staging/${campaign}/${file.assignmentId}/${file.uploadId}`,
    }));
    if (!staged.Body || staged.ContentLength !== file.size || staged.ContentType !== file.contentType) {
      if (staged.Body && "destroy" in staged.Body) staged.Body.destroy();
      throw new MediaError(422);
    }
    const body = await staged.Body.transformToByteArray();
    if (body.byteLength !== file.size || createHash("sha256").update(body).digest("base64") !== file.checksum
      || !await isVideo(body, file.contentType)) throw new MediaError(422);

    // Only the server can create a final object. Staging URLs can never mutate it.
    const key = videoKey(campaign, file.assignmentId, file.uploadId);
    await s3.send(new PutObjectCommand({
      Bucket: bucket, Key: key, Body: body, ContentLength: body.byteLength,
      ContentType: file.contentType, ChecksumSHA256: file.checksum, IfNoneMatch: "*",
    }));
    return Response.json({ key });
  });
}
