import { isIP } from "node:net";

/**
 * The address of the caller, kept as evidence of the acceptance. CloudFront writes the first
 * header itself. The last address of the second comes from the nearest proxy; the caller can
 * invent the ones before it.
 */
export function clientIp(headers: Headers) {
  const viewer = headers.get("cloudfront-viewer-address")?.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const ip = [viewer, forwarded].find((value) => value && isIP(value));
  if (!ip) throw new Error("The request has no client address.");
  return ip;
}
