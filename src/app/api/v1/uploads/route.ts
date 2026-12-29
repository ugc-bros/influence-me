import { signUpload } from "@/app/api/storage/storage";
import { route } from "@/lib/api";
import { stagingKey } from "@/lib/upload-input";
import { requireUpload } from "@/lib/uploads";

export const POST = route(async (request) => {
  const { folder, file } = await requireUpload(request);
  const upload_id = crypto.randomUUID();
  const upload_url = await signUpload(stagingKey(folder, upload_id), file);
  return Response.json({ upload_id, upload_url }, { status: 201 });
});
