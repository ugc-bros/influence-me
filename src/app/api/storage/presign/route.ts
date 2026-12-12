import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";

const ALLOWED_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
]);
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB direct-to-S3 limit

/**
 * Generates a short-lived presigned Amazon S3 PUT URL for direct browser video uploads,
 * avoiding Amplify compute's 6 MB request body cap.
 * Reads BUCKET_NAME and BUCKET_REGION injected by `aws amplifygen3 integration connect s3`.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      contentType?: string;
      fileSizeBytes?: number;
      campaignSlug?: string;
    };

    const contentType = (body.contentType ?? "video/mp4").toLowerCase();
    const fileSizeBytes = Number(body.fileSizeBytes ?? 0);

    if (!ALLOWED_TYPES.has(contentType)) {
      return NextResponse.json(
        { error: "Only MP4, MOV, or WebM vertical videos are supported." },
        { status: 400 },
      );
    }
    if (fileSizeBytes <= 0 || fileSizeBytes > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "Video size must be between 1 byte and 100 MB." },
        { status: 413 },
      );
    }

    const ext = contentType === "video/quicktime" ? "mov" : contentType === "video/webm" ? "webm" : "mp4";
    const key = `deliverables/${crypto.randomUUID()}.${ext}`;

    const bucket = process.env.BUCKET_NAME;
    const region = process.env.BUCKET_REGION;

    if (!bucket || !region) {
      return NextResponse.json({
        mode: "demo-local",
        key,
        message:
          "S3 integration not attached in this local preview; using local metadata mode until `aws amplifygen3 integration connect s3` is configured.",
      });
    }

    const s3 = new S3Client({ region });
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    return NextResponse.json({
      mode: "s3",
      bucket,
      region,
      key,
      uploadUrl,
    });
  } catch (error) {
    console.error("[/api/storage/presign] error:", error);
    return NextResponse.json(
      { error: "Could not prepare video upload URL." },
      { status: 500 },
    );
  }
}
