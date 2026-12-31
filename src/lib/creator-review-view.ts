import type { CatalogItem } from "./catalog";
import type { SocialAccount } from "./creator";

// What the API answers about the Verification of a creator. The screens and the server share it.

export const creatorStatuses = ["onboarding", "in_review", "active", "suspended", "banned"] as const;
export type CreatorStatus = (typeof creatorStatuses)[number];
export const reviewNoteMax = 2000;

/** What GET /api/v1/me/creator/review answers. */
export type CreatorReview = {
  status: CreatorStatus;
  submitted_at: string | null;
  academy_certified_at: string | null;
  identity_verified_at: string | null;
  review_note: string | null;
  test_videos: { position: number; updated_at: string }[];
};

export type TestVideo = { position: number; updated_at: string; reviewed_at: string | null; review_note: string | null };

/** What an Admin sees of a creator. */
export type AdminCreator = {
  id: string;
  username: string;
  display_name: string;
  status: CreatorStatus;
  level: string;
  country: string | null;
  state: string | null;
  languages: string[];
  tagline: string | null;
  bio: string | null;
  academy_certified_at: string | null;
  submitted_at: string | null;
  niches: CatalogItem[];
  social_accounts: SocialAccount[];
  review_note: string | null;
  test_videos: TestVideo[];
};
