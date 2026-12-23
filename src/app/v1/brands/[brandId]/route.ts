import { z } from "zod";
import { ApiError, parseInput, queryData, readBody, requireSession, route, textField } from "@/lib/api";

type Context = { params: Promise<{ brandId: string }> };

const fields = "id,name,website_url,category,logo_file_key,country,charge_currency,onboarding_step,status";
const website = "Escribe una dirección web válida, con http:// o https://.";
const params = z.object({ brand_id: z.uuid("El identificador de la Marca no es válido.") });
// A field that is missing or null stays as it is.
const changes = z.object({
  name: textField(80, "Escribe el nombre de la Marca, de hasta 80 caracteres.").nullish(),
  website_url: textField(2048, website).pipe(z.url({ protocol: /^https?$/, error: website })).nullish(),
  category: textField(80, "Escribe una categoría de hasta 80 caracteres.").nullish(),
});

async function brandId(context: Context) {
  return parseInput(params, { brand_id: (await context.params).brandId }).brand_id;
}

// Row policies hide other people's brands, so they look the same as missing ones.
function found<T>(brand: T | null) {
  if (!brand) throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");
  return Response.json(brand);
}

export const GET = route(async (request, context: Context) => {
  const { db } = await requireSession(request);
  const id = await brandId(context);
  return found(queryData(await db.from("brands").select(fields).eq("id", id).maybeSingle()));
});

export const PATCH = route(async (request, context: Context) => {
  const { db } = await requireSession(request);
  const id = await brandId(context);
  const input = await readBody(request, changes);
  const update = Object.fromEntries(Object.entries(input).filter(([, value]) => value != null));
  const read = () => db.from("brands").select(fields).eq("id", id).maybeSingle();
  if (!Object.keys(update).length) return found(queryData(await read()));
  const saved = queryData(await db.from("brands")
    .update({ ...update, updated_at: new Date().toISOString() }).eq("id", id).select(fields).maybeSingle());
  // Members can read the brand, but only its owner can change it.
  if (!saved && queryData(await read())) {
    throw new ApiError(403, "not_brand_owner", "Solo el dueño de la Marca puede cambiar sus datos.");
  }
  return found(saved);
});
