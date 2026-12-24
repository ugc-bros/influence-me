import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireSession } from "@/lib/api";
import { uploadRequest } from "@/lib/video";
import { assignedCreator, mediaResponse, privateBucket } from "@/app/api/storage/storage";

export function POST(request: Request) {
  return mediaResponse(async () => {
    const { db } = await requireSession(request);
    const file = uploadRequest.parse(await request.json());
    const campaign = await assignedCreator(db, file.assignmentId);
    const { bucket, s3 } = privateBucket();
    const uploadId = crypto.randomUUID();
    const command = new PutObjectCommand({
      Bucket: bucket, Key: `onset/staging/${campaign}/${file.assignmentId}/${uploadId}`,
      ContentType: file.contentType, ContentLength: file.size,
      ChecksumSHA256: file.checksum, IfNoneMatch: "*",
    });
    const uploadUrl = await getSignedUrl(s3, command, {
      expiresIn: 120, signableHeaders: new Set(["content-type", "content-length", "if-none-match"]),
    });
    return Response.json({ uploadId, uploadUrl });
  });
}
