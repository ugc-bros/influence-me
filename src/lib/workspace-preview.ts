export type WorkspaceRole = "brand" | "creator";
export type OnboardingGoal = "paid_ads" | "organic_canvas" | "influencer";
export type OnboardingMetric = "views" | "installs" | "customers";
export type CreatorPlanId = "starter" | "pro" | "studio";
export type CreatorSocialId = "tiktok" | "instagram" | "youtube" | "facebook";

export interface CreatorStudioProfileItem {
  id: string;
  name: string;
  handle: string;
  kind: "personal" | "brand";
  channels: CreatorSocialId[];
}

export interface CreatorTeamMember {
  id: string;
  name: string;
  email: string;
  role: "Editor" | "Manager";
  status: "Active" | "Invited";
}

export interface SavedWizardCampaign {
  id: string;
  title: string;
  format: string;
  tier: "bronze" | "silver" | "gold";
  creators: number;
  deliverables: string;
  weeklyUsd: number;
  status: string;
  platforms: string[];
  digestEnabled: boolean;
}

export interface WorkspaceProfile {
  role: WorkspaceRole;
  brandName: string;
  brandWebsite: string;
  brandSummary: string;
  brandType: string;
  brandNiches: string[];
  brandFocus: "classic_ugc" | "canvas" | "both";
  goal: OnboardingGoal;
  experience: string;
  metric: OnboardingMetric;
  monthlyTarget: number;
  targetAgeRanges: string[];
  targetAudienceNote: string;
  plannedPostsPerMonth: number;
  plannedCreators: number;
  plannedSpendUsd: number;
  invitedCreators: string[];
  createdCampaigns: SavedWizardCampaign[];
  creatorName: string;
  creatorHandle: string;
  creatorLocation: string;
  creatorNiches: string[];
  creatorSocials: string[];
  creatorPlan: CreatorPlanId;
  creatorProfiles: CreatorStudioProfileItem[];
  activeCreatorProfileId: string;
  creatorTeam: CreatorTeamMember[];
  onboarded: boolean;
}

const STORAGE_KEY = "onset-workspace-profile-v1";

export const DEFAULT_WORKSPACE_PROFILE: WorkspaceProfile = {
  role: "brand",
  brandName: "Orbit Notes",
  brandWebsite: "https://orbit-notes.example",
  brandSummary:
    "We build a study and voice-notes app that turns scattered ideas into structured daily tasks in seconds.",
  brandType: "App",
  brandNiches: ["Apps", "Education & Learning"],
  brandFocus: "both",
  goal: "organic_canvas",
  experience: "just_started",
  metric: "installs",
  monthlyTarget: 100000,
  targetAgeRanges: ["18-24", "25-34"],
  targetAudienceNote: "",
  plannedPostsPerMonth: 90,
  plannedCreators: 3,
  plannedSpendUsd: 2400,
  invitedCreators: [],
  createdCampaigns: [],
  creatorName: "Daniela Rivera",
  creatorHandle: "daniela-ugc",
  creatorLocation: "Mexico City, MX",
  creatorNiches: ["Apps", "Beauty & Skincare", "Health & Fitness"],
  creatorSocials: ["TikTok", "Instagram", "YouTube", "Facebook"],
  creatorPlan: "pro",
  creatorProfiles: [
    {
      id: "prof-personal",
      name: "Daniela Personal",
      handle: "@daniela-ugc",
      kind: "personal",
      channels: ["tiktok", "instagram", "youtube", "facebook"],
    },
    {
      id: "prof-korafit",
      name: "Kora Fit Canvas",
      handle: "@korafit.daily",
      kind: "brand",
      channels: ["tiktok", "instagram", "youtube", "facebook"],
    },
  ],
  activeCreatorProfileId: "prof-personal",
  creatorTeam: [
    {
      id: "tm-1",
      name: "Carlos Méndez",
      email: "carlos@studio-edit.example",
      role: "Editor",
      status: "Active",
    },
  ],
  onboarded: false,
};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedProfile: WorkspaceProfile = DEFAULT_WORKSPACE_PROFILE;

export function readWorkspaceProfile(): WorkspaceProfile {
  if (typeof window === "undefined") return DEFAULT_WORKSPACE_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedProfile;
    cachedRaw = raw;
    if (!raw) {
      cachedProfile = DEFAULT_WORKSPACE_PROFILE;
      return cachedProfile;
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceProfile>;
    cachedProfile = {
      ...DEFAULT_WORKSPACE_PROFILE,
      ...parsed,
      role: parsed.role === "creator" ? "creator" : "brand",
      brandNiches:
        Array.isArray(parsed.brandNiches) && parsed.brandNiches.length
          ? parsed.brandNiches.slice(0, 4)
          : DEFAULT_WORKSPACE_PROFILE.brandNiches,
      targetAgeRanges:
        Array.isArray(parsed.targetAgeRanges)
          ? parsed.targetAgeRanges.slice(0, 5)
          : DEFAULT_WORKSPACE_PROFILE.targetAgeRanges,
      targetAudienceNote:
        typeof parsed.targetAudienceNote === "string"
          ? parsed.targetAudienceNote.slice(0, 300)
          : DEFAULT_WORKSPACE_PROFILE.targetAudienceNote,
      invitedCreators: Array.isArray(parsed.invitedCreators)
        ? parsed.invitedCreators
        : [],
      createdCampaigns: Array.isArray(parsed.createdCampaigns)
        ? parsed.createdCampaigns
        : [],
      creatorNiches:
        Array.isArray(parsed.creatorNiches) && parsed.creatorNiches.length
          ? parsed.creatorNiches.slice(0, 3)
          : DEFAULT_WORKSPACE_PROFILE.creatorNiches,
      creatorSocials:
        Array.isArray(parsed.creatorSocials) && parsed.creatorSocials.length
          ? parsed.creatorSocials
          : DEFAULT_WORKSPACE_PROFILE.creatorSocials,
      creatorPlan:
        parsed.creatorPlan === "starter" ||
        parsed.creatorPlan === "pro" ||
        parsed.creatorPlan === "studio"
          ? parsed.creatorPlan
          : DEFAULT_WORKSPACE_PROFILE.creatorPlan,
      creatorProfiles:
        Array.isArray(parsed.creatorProfiles) && parsed.creatorProfiles.length
          ? parsed.creatorProfiles
          : DEFAULT_WORKSPACE_PROFILE.creatorProfiles,
      activeCreatorProfileId:
        typeof parsed.activeCreatorProfileId === "string" &&
        parsed.activeCreatorProfileId
          ? parsed.activeCreatorProfileId
          : DEFAULT_WORKSPACE_PROFILE.activeCreatorProfileId,
      creatorTeam: Array.isArray(parsed.creatorTeam)
        ? parsed.creatorTeam
        : DEFAULT_WORKSPACE_PROFILE.creatorTeam,
    };
    return cachedProfile;
  } catch {
    return DEFAULT_WORKSPACE_PROFILE;
  }
}

export function saveWorkspaceProfile(
  patch: Partial<WorkspaceProfile>,
): WorkspaceProfile {
  const next: WorkspaceProfile = {
    ...readWorkspaceProfile(),
    ...patch,
  };
  cachedProfile = next;
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(next);
      cachedRaw = serialized;
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  }
  listeners.forEach((listener) => listener());
  return next;
}

export function subscribeWorkspaceProfile(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) listener();
  }
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
