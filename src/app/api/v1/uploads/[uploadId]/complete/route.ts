import { S3ServiceException } from "@aws-sdk/client-s3";
import { finishUpload } from "@/app/api/storage/storage";
import { ApiError, route } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { isVideo } from "@/lib/inspect-video";
import { fileKey, isDocument, stagingKey } from "@/lib/upload-input";
import { fromStorage, requireUpload } from "@/lib/uploads";
import { mediaType } from "@/lib/video";

const uploadNotFound = () => new ApiError(404, "upload_not_found", "No encontramos ese archivo. Súbelo de nuevo.");

export const POST = route(async (request, { params }: { params: Promise<{ uploadId: string }> }) => {
  const { folder, file } = await requireUpload(request);
  const { uploadId } = await params;
  if (!isUuid(uploadId)) throw uploadNotFound();
  const file_key = fileKey(folder, uploadId);
  const isValid = (body: Uint8Array, type: typeof file.contentType) => {
    const video = mediaType.safeParse(type);
    return video.success ? isVideo(body, video.data) : isDocument(body, type as Parameters<typeof isDocument>[1]);
  };
  await fromStorage(finishUpload(stagingKey(folder, uploadId), file_key, file, isValid).catch((error) => {
    // Already completed with this same file, which was just checked again. A retry gets the same answer.
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412) return;
    throw error;
  }), uploadNotFound());
  return Response.json({ file_key });
});
