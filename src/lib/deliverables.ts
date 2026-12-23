import { z } from "zod";
import type { Campaign, Workspace } from "./campaigns";

type PrivateWorkspace = Extract<Workspace, { kind: "amplify" }>;
const profile = z.object({
  role: z.enum(["brand", "creator"]),
  creator_code: z.uuid().nullable(),
});
export const assignmentSchema = z.object({
  id: z.uuid(), campaign_id: z.uuid(), creator_label: z.string(),
  brief_json: z.object({
    campaignTitle: z.string(), brandName: z.string(), requiredDisclosure: z.string(),
    requiredMentions: z.array(z.string()), cta: z.string(), targetDurationSec: z.number(),
    goal: z.string().optional(), shotList: z.array(z.string()),
  }),
});
const submission = z.object({
  title: z.string().trim().min(1).max(180),
  transcript: z.string().trim().min(1).max(12000),
  duration_sec: z.int().min(1).max(3600),
  disclosure_overlay: z.boolean(), face_on_camera: z.boolean(), audio_clear: z.boolean(),
});
const report = z.object({
  source: z.enum(["demo-simulator", "amazon-bedrock"]), modelId: z.string().optional(),
  verdict: z.enum(["ai_approved", "changes_requested"]),
  score: z.number().min(0).max(100), summary: z.string(),
  video: z.object({
    format: z.enum(["mp4", "mov", "webm"]), duration: z.number().positive(), audioTrack: z.boolean(),
    inputTokens: z.int().nonnegative(), outputTokens: z.int().nonnegative(),
    estimatedUsd: z.number().nonnegative(), latencyMs: z.int().nonnegative(),
  }).optional(),
  checks: z.array(z.object({
    atSec: z.number().nonnegative().nullable().optional(),
    id: z.string(), label: z.string(), passed: z.boolean(), evidence: z.string(),
  })).min(1),
  transcript: z.string(), recommendedAction: z.string(),
});
export const deliverySchema = submission.extend({
  id: z.uuid(), assignment_id: z.uuid(), s3_key: z.string().nullable(), created_at: z.string(), updated_at: z.string(),
  status: z.enum(["pending_review", "changes_requested", "approved"]),
  brand_feedback: z.string(),
  ai_review_json: z.union([report, z.strictObject({}).transform(() => null)]),
});
export type Assignment = z.infer<typeof assignmentSchema>;
export type Delivery = z.infer<typeof deliverySchema>;
export type Submission = z.infer<typeof submission>;
export type Profile = z.infer<typeof profile>;
export type Decision = "approved" | "changes_requested";
const fields = Object.keys(deliverySchema.shape).join(",");

export async function getProfile(store: PrivateWorkspace): Promise<Profile> {
  const { data, error } = await store.client.from("profiles")
    .select("role,creator_code").eq("id", store.ownerId).single();
  if (error) throw error;
  return profile.parse(data);
}

export async function assignCreator(store: PrivateWorkspace, campaign: Campaign, code: string, label: string) {
  const share = {
    campaign_id: campaign.id, creator_code: z.uuid().parse(code.trim()),
    creator_label: z.string().trim().min(1).max(80).parse(label),
    brief_json: campaign.brief_json,
  };
  const { data, error } = await store.client.from("campaign_assignments").insert(share).select("id").single();
  if (error) throw error;
  return z.uuid().parse(data?.id);
}

export async function listAssignments(store: PrivateWorkspace, id?: string): Promise<Assignment[]> {
  if (id !== undefined && !z.uuid().safeParse(id).success) return [];
  let query = store.client.from("campaign_assignments")
    .select(Object.keys(assignmentSchema.shape).join(",")).order("created_at", { ascending: false });
  if (id) query = query.eq("id", id);
  const { data, error } = await query;
  if (error) throw error;
  return z.array(assignmentSchema).parse(data);
}

export async function getHistory(store: PrivateWorkspace, assignmentId: string): Promise<Delivery[]> {
  const { data, error } = await store.client.from("workspace_deliverables").select(fields)
    .eq("assignment_id", assignmentId).order("created_at", { ascending: false });
  if (error) throw error;
  return z.array(deliverySchema).parse(data);
}

export async function submitVersion(store: PrivateWorkspace, job: Assignment, draft: Submission, videoKey?: string) {
  const validated = submission.parse(draft);
  const { data, error } = await store.client.from("workspace_deliverables").insert({
    assignment_id: job.id, campaign_id: job.campaign_id, ...validated,
    ...(videoKey ? { s3_key: videoKey } : {}),
  }).select(fields).single();
  if (error) throw error;
  return deliverySchema.parse(data);
}

export function reviewInput(job: Assignment, item: Delivery) {
  if (item.assignment_id !== job.id || item.status !== "pending_review" || item.ai_review_json) {
    throw new Error("Review unavailable.");
  }
  const brief = job.brief_json;
  return {
    brandName: brief.brandName, requiredMentions: brief.requiredMentions,
    requiredDisclosure: brief.requiredDisclosure, cta: brief.cta, targetDurationSec: brief.targetDurationSec,
    deliverableTitle: item.title, durationSec: item.duration_sec, transcript: item.transcript,
    hasDisclosureOverlay: item.disclosure_overlay, hasFaceOnCamera: item.face_on_camera,
    audioClear: item.audio_clear,
  };
}

async function updatePending(store: PrivateWorkspace, item: Delivery, values: Record<string, unknown>) {
  if (item.status !== "pending_review") throw new Error("Decision already recorded.");
  const { data, error } = await store.client.from("workspace_deliverables").update(values)
    .eq("id", item.id).eq("assignment_id", item.assignment_id)
    .eq("status", "pending_review").eq("updated_at", item.updated_at).select(fields).single();
  if (error) throw error;
  return deliverySchema.parse(data);
}

export async function saveReview(store: PrivateWorkspace, item: Delivery, result: unknown) {
  if (item.ai_review_json) throw new Error("Review already recorded.");
  const validated = report.parse(result);
  if (validated.transcript !== item.transcript) throw new Error("Unexpected transcript.");
  return updatePending(store, item, { ai_review_json: validated });
}

export async function decide(store: PrivateWorkspace, item: Delivery, status: Decision, notes: string) {
  if (!item.ai_review_json) throw new Error("Review the submission first.");
  const feedback = notes.trim();
  if (feedback.length > 2000 || (status === "changes_requested" && !feedback)) {
    throw new Error("Describe the changes needed in 2,000 characters or fewer.");
  }
  return updatePending(store, item, { status, brand_feedback: feedback });
}
