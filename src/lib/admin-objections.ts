import { randomUUID } from "node:crypto";
import { ApiError, callServer, serverData, serverDatabase } from "@/lib/api";
import { isUuid } from "@/lib/brand";
import type {
  AdminObjection, Objection, ObjectionReason, ObjectionState, PeriodKind,
} from "@/lib/objections";

export type ObjectionContext = { params: Promise<{ objectionId: string }> };

const adminFields = "id,reason_code,description,status,created_at,resolved_at,resolution_note," +
  "period:periods!inner(id,period_kind,sequence,starts_on,ends_on,validated_at,objection_deadline," +
  "contract:contracts!inner(id,kind," +
  "campaign:campaigns!inner(id,title,brief)," +
  "brand:brands!inner(id,name)," +
  "creator:creators!inner(id,username,display_name)))," +
  "objection_deliverables(upheld,deliverable:deliverables!inner(id,sequence,due_at," +
  "versions:deliverable_versions(round,submitted_at)," +
  "publication:publications(platform,url,published_at)))";

type AdminObjectionRow = {
  id: string;
  reason_code: ObjectionReason;
  description: string;
  status: ObjectionState;
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
  period: {
    id: string;
    period_kind: PeriodKind;
    sequence: number;
    starts_on: string;
    ends_on: string;
    validated_at: string | null;
    objection_deadline: string | null;
    contract: {
      id: string;
      kind: "classic" | "canvas";
      campaign: { id: string; title: string; brief: string };
      brand: { id: string; name: string };
      creator: { id: string; username: string; display_name: string };
    };
  };
  objection_deliverables: {
    upheld: boolean | null;
    deliverable: {
      id: string;
      sequence: number;
      due_at: string;
      versions: { round: number; submitted_at: string }[];
      publication: { platform: string; url: string; published_at: string } | null;
    };
  }[];
};

function adminObjectionOf(row: AdminObjectionRow): AdminObjection {
  const { contract } = row.period;
  const deliverables = row.objection_deliverables.map(({ upheld, deliverable }) => {
    const latest = deliverable.versions.reduce<{ round: number; submitted_at: string } | undefined>(
      (found, version) => !found || version.round > found.round ? version : found,
      undefined,
    );
    return {
      deliverable_id: deliverable.id,
      upheld,
      sequence: deliverable.sequence,
      due_at: deliverable.due_at,
      submitted_at: latest?.submitted_at ?? null,
      publication: deliverable.publication && {
        platform: deliverable.publication.platform,
        url: deliverable.publication.url,
        published_at: deliverable.publication.published_at,
      },
    };
  }).sort((a, b) => a.sequence - b.sequence || a.deliverable_id.localeCompare(b.deliverable_id));
  return {
    id: row.id,
    reason_code: row.reason_code,
    description: row.description,
    status: row.status,
    created_at: row.created_at,
    resolved_at: row.resolved_at,
    resolution_note: row.resolution_note,
    period: {
      id: row.period.id,
      period_kind: row.period.period_kind,
      sequence: row.period.sequence,
      starts_on: row.period.starts_on,
      ends_on: row.period.ends_on,
      validated_at: row.period.validated_at,
      objection_deadline: row.period.objection_deadline,
    },
    contract: { id: contract.id, kind: contract.kind },
    campaign: {
      id: contract.campaign.id, title: contract.campaign.title, brief: contract.campaign.brief,
    },
    brand: { id: contract.brand.id, name: contract.brand.name },
    creator: {
      id: contract.creator.id,
      username: contract.creator.username,
      display_name: contract.creator.display_name,
    },
    deliverables,
  };
}

/** The Objections, the oldest first. Only for Admins. */
export async function listObjections(status?: ObjectionState) {
  const objections = serverDatabase().from("objections").select(adminFields);
  const rows = serverData(await (status ? objections.eq("status", status) : objections)
    .order("created_at").order("id")) as unknown as AdminObjectionRow[];
  return rows.map(adminObjectionOf);
}

const objectionFields = "id,period_id,reason_code,description,status,created_at,resolved_at," +
  "resolution_note,objection_deliverables(deliverable_id,upheld,deliverable:deliverables(sequence))";

type ObjectionRow = Pick<Objection,
  "id" | "period_id" | "reason_code" | "description" | "status" | "created_at" |
  "resolved_at" | "resolution_note"> & {
    objection_deliverables: {
      deliverable_id: string;
      upheld: boolean | null;
      deliverable: { sequence: number };
    }[];
  };

/** One Objection as both sides read it, without who raised or resolved it. */
async function readObjection(id: string): Promise<Objection> {
  const row = serverData(await serverDatabase().from("objections").select(objectionFields)
    .eq("id", id).maybeSingle()) as unknown as ObjectionRow | null;
  if (!row) throw objectionNotFound();
  const { objection_deliverables, ...objection } = row;
  return {
    ...objection,
    deliverables: objection_deliverables
      .toSorted((a, b) => a.deliverable.sequence - b.deliverable.sequence
        || a.deliverable_id.localeCompare(b.deliverable_id))
      .map(({ deliverable_id, upheld }) => ({ deliverable_id, upheld })),
  };
}

const objectionNotFound = () =>
  new ApiError(404, "objection_not_found", "No encontramos esa Objeción.");

/** Decides every objected Deliverable once, returns the Period to validated and logs it. */
export async function resolveObjection(
  adminId: string,
  objectionId: string,
  resolution: { deliverables: { deliverable_id: string; upheld: boolean }[]; resolution_note: string },
  evidence: { client_ip: string; client_agent: string },
) {
  if (!isUuid(objectionId)) throw objectionNotFound();
  const [{ outcome }] = await callServer<{ outcome: string }>("resolve_objection", {
    resolved_id: objectionId,
    admin_id: adminId,
    decisions: resolution.deliverables,
    note: resolution.resolution_note,
    client_ip: evidence.client_ip,
    client_agent: evidence.client_agent,
    call_id: randomUUID(),
  });
  if (outcome === "not_found") throw objectionNotFound();
  if (outcome === "already_resolved") {
    throw new ApiError(409, "objection_already_resolved", "Esta Objeción ya fue resuelta.");
  }
  if (outcome === "invalid_deliverables") {
    throw new ApiError(400, "invalid_deliverables", "Decide cada Entrega objetada, una sola vez.");
  }
  if (outcome !== "saved") throw new Error(`Unexpected outcome from resolve_objection: ${outcome}`);
  return readObjection(objectionId);
}
