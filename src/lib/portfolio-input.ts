import { z } from "zod";
import { httpsAddress, languages } from "./creator-input.ts";
import { textField } from "./text-field.ts";

// What a Creator writes about a portfolio video. A field that is missing or null did not arrive.

const string = z.string().nullish();

export const chooseFormat = "Elige un formato de la lista.";
export const chooseSector = "Elige un sector de la lista.";
const chooseLanguage = "Elige un idioma de la lista.";
const choosePosition = "Elige una posición de 1 a 1000.";
const videoKeyMessage = "El archivo del video no es válido.";
const sourceUrlMessage = "Escribe el enlace del video: empieza con https:// y lleva hasta 500 caracteres.";
export const noPortfolioVideoMedia = "Manda el archivo del video o su enlace.";

const brandName = textField(80, "Escribe la marca del video, de hasta 80 caracteres.");
const productName = textField(100, "Escribe el producto del video, de hasta 100 caracteres.");
const formatId = z.guid(chooseFormat);
const sectorId = z.guid(chooseSector);
const language = z.enum(languages, chooseLanguage);

// An empty text erases the optional key or link. Missing or null keeps what was there.
const videoAssetId = string
  .transform((value) => (value == null ? null : value.trim().toWellFormed().normalize("NFC")))
  .refine((value) => value === null || value === "" || ([...value].length <= 300 && !value.includes("\0")),
    videoKeyMessage);
const sourceUrl = string
  .transform((value) => (value == null ? null : value.trim()))
  .refine((value) => value === null || value === "" || httpsAddress(value, 500) !== null, sourceUrlMessage)
  .transform((value) => (value === null || value === "" ? value : httpsAddress(value, 500)));

const isFeatured = z.boolean().nullish();
const position = z.int(choosePosition).min(1, choosePosition).max(1000, choosePosition).nullish();

export const portfolioVideoShape = z.object({
  brand_name: string, product_name: string, format_id: string, sector_id: string, language: string,
  video_asset_id: string, source_url: string, is_featured: z.boolean().nullish(), position: z.number().nullish(),
});

export const newPortfolioVideoRules = z.object({
  brand_name: brandName,
  product_name: productName,
  format_id: formatId,
  sector_id: sectorId,
  language,
  video_asset_id: videoAssetId,
  source_url: sourceUrl,
}).superRefine((video, context) => {
  if (!video.video_asset_id && !video.source_url) {
    context.addIssue({ code: "custom", path: ["video_asset_id"], message: noPortfolioVideoMedia });
  }
});

export const portfolioVideoChangesRules = z.object({
  brand_name: brandName.nullish(),
  product_name: productName.nullish(),
  format_id: formatId.nullish(),
  sector_id: sectorId.nullish(),
  language: language.nullish(),
  video_asset_id: videoAssetId,
  source_url: sourceUrl,
  is_featured: isFeatured,
  position,
});
