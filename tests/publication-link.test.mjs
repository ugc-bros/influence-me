import { test } from "node:test";
import assert from "node:assert/strict";
import { postOf } from "../src/lib/publication-link.ts";

const full = (link, platform, id) => assert.deepEqual(postOf(link), { platform, id }, link);
const missing = (link, platform) => assert.deepEqual(postOf(link), { platform, id: null }, link);

const tiktokId = "7451234567890123456";
const instagramId = "CxYz1234AbC";
const youtubeId = "dQw4w9WgXcQ";

test("reads the video id from the full links of the three networks", () => {
  full(`https://www.tiktok.com/@onset.studio/video/${tiktokId}?is_from_webapp=1&sender_device=pc`, "tiktok", tiktokId);
  full(`https://m.tiktok.com/@onset.studio/video/${tiktokId}`, "tiktok", tiktokId);
  full(`https://www.instagram.com/p/${instagramId}/?igsh=tracking`, "instagram", instagramId);
  full(`https://www.instagram.com/reel/${instagramId}?utm_source=ig_web`, "instagram", instagramId);
  full(`https://www.instagram.com/reels/${instagramId}/`, "instagram", instagramId);
  full(`https://m.instagram.com/tv/${instagramId}/`, "instagram", instagramId);
  full(`https://www.instagram.com/onset.studio/p/${instagramId}/`, "instagram", instagramId);
  full(`https://www.instagram.com/onset_studio/reel/${instagramId}/?igsh=tracking`, "instagram", instagramId);
  full(`https://www.youtube.com/watch?v=${youtubeId}&si=tracking`, "youtube", youtubeId);
  full(`https://www.youtube.com/watch/?v=${youtubeId}`, "youtube", youtubeId);
  full(`https://m.youtube.com/watch?v=${youtubeId}`, "youtube", youtubeId);
  full(`https://www.youtube.com/shorts/${youtubeId}?feature=share`, "youtube", youtubeId);
  full(`https://www.youtube.com/live/${youtubeId}?si=tracking`, "youtube", youtubeId);
  full(`https://youtu.be/${youtubeId}?si=tracking`, "youtube", youtubeId);
  full(`https://youtu.be/${youtubeId}/`, "youtube", youtubeId);
});

test("short and share links keep the network but carry no id", () => {
  missing("https://vm.tiktok.com/ZMabc123/", "tiktok");
  missing("https://vt.tiktok.com/ZSabc123/", "tiktok");
  missing("https://www.tiktok.com/t/ZTabc123/", "tiktok");
  missing(`https://www.instagram.com/share/reel/${instagramId}/`, "instagram");
  missing(`https://www.instagram.com/share/p/${instagramId}/`, "instagram");
  missing("https://www.youtube.com/redirect?q=https%3A%2F%2Fexample.com", "youtube");
});

test("profiles and audio links carry no id", () => {
  missing("https://www.tiktok.com/@onset.studio", "tiktok");
  missing("https://www.tiktok.com/@onset.studio?lang=es", "tiktok");
  missing("https://www.instagram.com/onset.studio/", "instagram");
  missing("https://www.instagram.com/onset.studio", "instagram");
  missing("https://www.youtube.com/@onset", "youtube");
  missing("https://www.youtube.com/channel/UCabcdefghijk", "youtube");
  missing("https://www.instagram.com/reels/audio/1234567890123456/", "instagram");
  missing("https://www.instagram.com/reel/audio/1234567890123456?igsh=tracking", "instagram");
});

test("rejects links whose video id does not have the network's format", () => {
  missing("https://www.tiktok.com/@onset.studio/video/abc", "tiktok");
  missing("https://www.instagram.com/p/short/", "instagram");
  missing("https://www.youtube.com/watch?v=short", "youtube");
  missing(`https://youtu.be/${youtubeId}x`, "youtube");
  missing(`https://www.youtube.com/shorts/${youtubeId}x`, "youtube");
});

test("rejects lookalike hosts, http links and anything that is not a URL", () => {
  for (const link of [
    "https://www.tiktok.com.evil.com/@a/video/7451234567890123456",
    "https://tiktok.com.evil.com/@a/video/7451234567890123456",
    "https://evil-tiktok.com/@a/video/7451234567890123456",
    "https://www.tiktok.co/@a/video/7451234567890123456",
    "https://www.tiktok.com@evil.com/@a/video/7451234567890123456",
    "https://evilinstagram.com/p/CxYz1234AbC/",
    "https://www.instagram.com.evil.com/p/CxYz1234AbC/",
    "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
    "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be.evil.com/dQw4w9WgXcQ",
    "http://www.tiktok.com/@a/video/7451234567890123456",
    "http://www.instagram.com/p/CxYz1234AbC/",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "http://youtu.be/dQw4w9WgXcQ",
    "not a link",
    "",
    "www.tiktok.com/@a/video/7451234567890123456",
    "youtu.be/dQw4w9WgXcQ",
    "mira https://youtu.be/dQw4w9WgXcQ",
    "https://example.com/watch?v=dQw4w9WgXcQ",
  ]) {
    assert.equal(postOf(link), null, link);
  }
});
