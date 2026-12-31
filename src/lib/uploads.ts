import { S3ServiceException } from "@aws-sdk/client-s3";
import { MediaError, storedFile } from "@/app/api/storage/storage";
import { ApiError, parseInput, queryData, readBody, requireSession, wholeBody } from "@/lib/api";
import { findMember, requirePermission } from "@/lib/brand";
import { deliverableFolder, evidenceFolder, isInFolder, logoFolder, portfolioFolder, testVideoFolder, type Upload, uploadRules, uploadShape } from "@/lib/upload-input";

type Session = Awaited<ReturnType<typeof requireSession>>;

/** The file that the request describes and its folder, once the caller may upload it there. */
export async function requireUpload(request: Request) {
  const session = await requireSession(request);
  const upload = parseInput(uploadRules, await readBody(request, wholeBody(uploadShape)));
  const { content_type: contentType, size, checksum } = upload;
  return { upload, folder: await folderOf(session, upload), file: { contentType, size, checksum } };
}

async function folderOf({ db, userId }: Session, upload: Upload) {
  if (upload.purpose === "logo") {
    const member = await findMember(db, upload.brand_id, userId);
    if (!member) throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");
    requirePermission(member, "brand.manage");
    return logoFolder(upload.brand_id);
  }

  // The Brand can read these rows too, so ask for the ones where the caller is the Creator.
  if (upload.purpose === "evidence") {
    const contract = queryData(await db.from("contracts").select("status,creators!inner(user_id)")
      .eq("id", upload.contract_id).eq("creators.user_id", userId).maybeSingle());
    if (!contract) throw new ApiError(404, "contract_not_found", "No encontramos ese Contrato.");
    if (contract.status !== "active") {
      throw new ApiError(409, "contract_not_active", "El Contrato no está activo.");
    }
    return evidenceFolder(upload.contract_id);
  }

  if (upload.purpose !== "deliverable_video") {
    const creator = queryData(await db.from("creators").select("id").eq("user_id", userId).maybeSingle());
    if (!creator) throw new ApiError(403, "not_creator", "Crea tu perfil de Creadora para continuar.");
    return (upload.purpose === "test_video" ? testVideoFolder : portfolioFolder)(creator.id as string);
  }

  const deliverable = queryData(await db.from("deliverables")
    .select("status,contract_id,contracts!inner(kind,status,creators!inner(user_id))")
    .eq("id", upload.deliverable_id).eq("contracts.creators.user_id", userId).maybeSingle(),
  ) as unknown as { status: string; contract_id: string; contracts: { kind: string; status: string } } | null;
  if (!deliverable) throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  const { kind, status } = deliverable.contracts;
  if (kind !== "classic" || status !== "active" || !["pending", "changes_requested"].includes(deliverable.status)) {
    throw new ApiError(409, "deliverable_not_open", "Esta Entrega no admite un video ahora.");
  }
  return deliverableFolder(deliverable.contract_id, upload.deliverable_id);
}

/** Runs a storage operation and gives its expected failures the errors of the API. */
export async function fromStorage<T>(work: Promise<T>, missing: ApiError) {
  try {
    return await work;
  } catch (error) {
    const status = error instanceof MediaError ? error.status
      : error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
    if (status === 404) throw missing;
    if (status === 409) throw new ApiError(409, "upload_in_progress", "El archivo se está guardando. Intenta de nuevo.");
    if (status === 416) throw new ApiError(400, "invalid_part", "El video no tiene esa parte.");
    if (status === 422) throw new ApiError(400, "invalid_file", "El archivo no coincide con lo que se anunció o está dañado.");
    throw error;
  }
}

const invalidLogoKey = () =>
  new ApiError(400, "invalid_logo_file_key", "Ese logo no está entre los archivos de tu Marca.");

/** Checks that a key belongs to the Brand's logo folder and that its file exists. */
export async function requireBrandLogoFile(brandId: string, key: string) {
  const invalid = invalidLogoKey();
  // The key is made with the Brand's identifier as the database writes it, in lowercase.
  if (!isInFolder(key, logoFolder(brandId.toLowerCase()))) throw invalid;
  await fromStorage(storedFile(key), invalid);
}
