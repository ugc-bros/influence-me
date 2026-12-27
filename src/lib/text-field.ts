import { z } from "zod";

/** Trimmed text with composed accents. Postgres cannot store the null character. */
export function textField(max: number, message: string) {
  return z.string(message).transform((s) => s.trim().toWellFormed().normalize("NFC"))
    .refine((s) => s !== "" && [...s].length <= max && !s.includes("\0"), message);
}
