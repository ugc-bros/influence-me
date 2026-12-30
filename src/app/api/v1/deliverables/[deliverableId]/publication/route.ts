import { z } from "zod";
import { parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import { type DeliverableContext, recordPublication } from "@/lib/contracts";
import { httpsAddress } from "@/lib/creator-input";
import { postOf, publicationPlatforms, type PublicationPlatform } from "@/lib/publication-link";

const fields = z.object({
  social_account_id: z.string().nullish(),
  platform: z.string().nullish(),
  url: z.string().nullish(),
  published_at: z.string().nullish(),
  external_post_id: z.string().nullish(),
});
const body = wholeBody(fields);
const publishedAt = z.iso.datetime({ offset: true });
const invalidUrl = "Escribe el enlace de la publicación: de la red elegida, con el video y hasta 500 caracteres.";

const rules = fields.superRefine((value, context) => {
  const fail = (field: string, message: string) => context.addIssue({ code: "custom", path: [field], message });
  if (!value.social_account_id || !isUuid(value.social_account_id)) {
    fail("social_account_id", "Elige una de tus cuentas de la lista.");
    return;
  }
  if (!publicationPlatforms.includes(value.platform as PublicationPlatform)) {
    fail("platform", "Elige TikTok, Instagram o YouTube.");
    return;
  }
  const url = value.url == null ? null : httpsAddress(value.url, 500);
  const post = url ? postOf(url) : null;
  if (!post || post.platform !== value.platform || !post.id) {
    fail("url", invalidUrl);
    return;
  }
  if (value.external_post_id != null && value.external_post_id !== post.id) {
    fail("external_post_id", "El identificador del video no coincide con el enlace.");
    return;
  }
  if (!value.published_at || !publishedAt.safeParse(value.published_at).success) {
    fail("published_at", "Escribe la fecha de publicación con su zona horaria.");
  }
}).transform((value) => {
  const url = httpsAddress(value.url!, 500)!;
  return {
    social_account_id: value.social_account_id!,
    platform: value.platform as PublicationPlatform,
    url,
    external_post_id: postOf(url)!.id!,
    published_at: value.published_at!,
  };
});

export const POST = route(async (request, context: DeliverableContext) => {
  const session = await requireSession(request);
  const input = parseInput(rules, await readBody(request, body));
  const publication = await recordPublication(session, (await context.params).deliverableId, input);
  return Response.json(publication, { status: 201 });
});
