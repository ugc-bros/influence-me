// The post behind a video link. The API and the form read it the same way, without calling the networks.

export type PublicationPlatform = "tiktok" | "instagram" | "youtube";
export const publicationPlatforms: PublicationPlatform[] = ["tiktok", "instagram", "youtube"];

const hosts: Record<string, PublicationPlatform> = {
  "tiktok.com": "tiktok", "vm.tiktok.com": "tiktok", "vt.tiktok.com": "tiktok",
  "instagram.com": "instagram", "youtube.com": "youtube", "youtu.be": "youtube",
};

/**
 * The network of a link and the id of its video. The id is null when the link does not carry it,
 * as in a short link, a share link or a profile. Null if it is not a link to one of the three networks.
 */
export function postOf(link: string): { platform: PublicationPlatform; id: string | null } | null {
  if (!URL.canParse(link)) return null;
  const { protocol, host: fullHost, pathname, searchParams } = new URL(link);
  const host = fullHost.replace(/^(www|m)\./, "");
  if (protocol !== "https:" || !Object.hasOwn(hosts, host)) return null;
  const platform = hosts[host];
  const idIn = (pattern: RegExp) => pathname.match(pattern)?.[1] ?? null;
  if (host === "tiktok.com") return { platform, id: idIn(/^\/@[^/]+\/video\/(\d+)\/?$/) };
  // instagram.com/share/reel/... carries a code of the share, not of the post.
  if (host === "instagram.com") return { platform, id: idIn(/^\/(?:(?!share\/)[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]{8,})\/?$/) };
  if (host === "youtu.be") return { platform, id: idIn(/^\/([\w-]{11})\/?$/) };
  if (host === "youtube.com") {
    const id = /^\/watch\/?$/.test(pathname) ? searchParams.get("v") : idIn(/^\/(?:shorts|live)\/([\w-]+)\/?$/);
    return { platform, id: id && /^[\w-]{11}$/.test(id) ? id : null };
  }
  return { platform, id: null };
}
