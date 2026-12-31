import { createHash, randomUUID } from "node:crypto";
import { readText, saveFile, signDownload, storedFile } from "@/app/api/storage/storage";
import { ApiError, callServer, queryData, type requireSession } from "@/lib/api";
import { findMember, isUuid, requirePermission } from "@/lib/brand";
import { candidacyChanged } from "@/lib/candidacies";
import { type ContractDraft, writeContract } from "@/lib/contract-document";
import type { Objection, ObjectionReason } from "@/lib/objections";
import { noCard } from "@/lib/payment-method";
import { chargePeriod } from "@/lib/period-charge";
import { markOverdue } from "@/lib/subscription";
import { readLegalText } from "@/lib/terms";
import { deliverableFolder, documentFolder, fileKey, isInFolder } from "@/lib/upload-input";
import { fromStorage } from "@/lib/uploads";

type Session = Awaited<ReturnType<typeof requireSession>>;
export type ContractContext = { params: Promise<{ contractId: string }> };
export type DeliverableContext = { params: Promise<{ deliverableId: string }> };
export type VersionContext = { params: Promise<{ versionId: string }> };
export type PeriodContext = { params: Promise<{ periodId: string }> };

const documentFields = "status,sha256,completed_at,template_version_id,file_key,document_signers(party,method,signed_at)";
const fields =
  "id,candidacy_id,campaign_id,brand_id,creator_id,kind,status,charge_currency,rate_card_id,creator_level_at_signing," +
  "brand_fee_rate,creator_fee_rate,creator_fee_rate_without_rfc,processing_fee_rate,processing_fee_fixed_cents," +
  "vat_rate,holdback_rate,starts_on,ends_on,signed_at,replaces_contract_id,termination_reason,charge_failed_at," +
  "created_at,updated_at," +
  "classic_terms:contract_classic_terms(video_count,price_per_video_cents,delivery_days,max_revision_rounds," +
  "usage_license_months,fixed_fee_cents)," +
  "canvas_terms:contract_canvas_terms(months,monthly_base_cents,videos_per_month,cpm_cents,bonus_cap_cents,bonus_validation_days)," +
  "add_ons:contract_add_ons(add_on_key,rate,amount_cents,expires_on)," +
  "signed_documents(status,document_signers(party))";

type Party = "brand" | "creator";
type Signer = { party: Party; method: string; signed_at: string };
type Row = {
  id: string;
  brand_id: string;
  creator_id: string;
  add_ons: { add_on_key: string }[];
  signed_documents: { status: string; document_signers: { party: Party }[] }[];
};

const contractOf = ({ signed_documents, add_ons, ...contract }: Row) => ({
  ...contract,
  add_ons: add_ons.sort((a, b) => (a.add_on_key < b.add_on_key ? -1 : 1)),
  signed_by: signed_documents.flatMap((document) => document.document_signers.map(({ party }) => party)).sort(),
});

const contractNotFound = () => new ApiError(404, "contract_not_found", "No encontramos ese Contrato.");

/** One contract as the caller sees it. The row policies hide the ones they are not a party to. */
export async function readContract(db: Session["db"], id: string) {
  const row = isUuid(id) ? queryData(await db.from("contracts").select(fields).eq("id", id).maybeSingle()) : null;
  if (!row) throw contractNotFound();
  return contractOf(row as unknown as Row);
}

/** The contracts of a brand or a creator, the newest first. */
export async function listContracts(db: Session["db"], side: "brand_id" | "creator_id", id: string) {
  const rows = queryData(await db.from("contracts").select(fields).eq(side, id)
    .order("created_at", { ascending: false }).order("id"));
  return (rows as unknown as Row[]).map(contractOf);
}

/** The document that both sides sign, with its text and a URL to its file. */
export async function readDocument(db: Session["db"], contractId: string) {
  const { id } = await readContract(db, contractId);
  const document = queryData(await db.from("signed_documents").select(documentFields).eq("contract_id", id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()) as unknown as
    { file_key: string; sha256: string; document_signers: Signer[] } | null;
  if (!document) throw new ApiError(404, "document_not_found", "Este Contrato no tiene documento.");
  const { file_key, document_signers, ...rest } = document;
  const text = await readText(file_key);
  // Better to fail than to show a text other than the one they sign.
  if (createHash("sha256").update(text).digest("hex") !== rest.sha256) throw new Error(`The document of contract ${id} changed.`);
  return {
    ...rest,
    signers: document_signers.sort((a, b) => (a.signed_at < b.signed_at ? -1 : 1)),
    text,
    url: await signDownload(file_key),
  };
}

// Without the key of the video, which has its own route, nor who decided.
const versionFields = "id,round,submitted_at,decision,decision_comment,decided_at";
const publicationFields = "id,social_account_id,platform,url,external_post_id,published_at";
const deliverableFields = "id,period_id,sequence,due_at,status,validation,invalid_reason,created_at,updated_at," +
  `versions:deliverable_versions(${versionFields}),` +
  `publication:publications(${publicationFields})`;
const deliverableDetailFields = "id,period_id,sequence,due_at,status,validation,invalid_reason,created_at,updated_at," +
  `versions:deliverable_versions(${versionFields}),` +
  `publication:publications(${publicationFields},view_readings(id,read_at,views,likes,comments,shares,source))`;

/** The deliverables of a contract in order, with their versions or their publication. */
export async function listDeliverables(db: Session["db"], contractId: string) {
  const { id } = await readContract(db, contractId);
  return queryData(await db.from("deliverables").select(deliverableFields).eq("contract_id", id)
    .order("sequence").order("round", { referencedTable: "versions" }));
}

type Publication = {
  id: string;
  social_account_id: string;
  platform: string;
  url: string;
  external_post_id: string;
  published_at: string;
};
type ViewReading = {
  id: string;
  read_at: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  source: string;
};

/** One deliverable with its versions, its publication and the view readings of that publication. */
export async function readDeliverable(db: Session["db"], id: string) {
  const row = isUuid(id) ? queryData(await db.from("deliverables").select(deliverableDetailFields)
    .eq("id", id).maybeSingle()) : null;
  if (!row) throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  const { publication, ...deliverable } = row as unknown as {
    publication: (Publication & { view_readings?: ViewReading[] }) | null;
  };
  const { view_readings = [], ...savedPublication } = publication ?? {};
  return {
    ...deliverable,
    publication: publication ? savedPublication as Publication : null,
    view_readings: view_readings.toSorted((a, b) => a.read_at.localeCompare(b.read_at) || a.id.localeCompare(b.id)),
  };
}

/** One version as the API returns it, without its video key or who decided. */
async function readVersion(db: Session["db"], id: string) {
  const row = queryData(await db.from("deliverable_versions").select(versionFields).eq("id", id).maybeSingle());
  if (!row) throw new ApiError(404, "version_not_found", "No encontramos esa Versión.");
  return row;
}

/** Adds the next version of a Classic deliverable of the calling Creator and leaves it submitted. */
export async function submitDeliverableVersion(session: Session, deliverableId: string, videoAssetId: string) {
  const { db, userId } = session;
  const target = isUuid(deliverableId) ? queryData(await db.from("deliverables")
    .select("id,contract_id,contracts!inner(creators!inner(user_id))").eq("id", deliverableId)
    .eq("contracts.creators.user_id", userId).maybeSingle()) : null;
  if (!target) throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  const { contract_id } = target as { contract_id: string };
  const invalidVideo = () => new ApiError(400, "invalid_video_asset_id", "El video no existe o no pertenece a esta Entrega.");
  if (!isInFolder(videoAssetId, deliverableFolder(contract_id, deliverableId))) throw invalidVideo();
  await fromStorage(storedFile(videoAssetId), invalidVideo());
  const [{ outcome, version_id }] = await callServer<{ outcome: string; version_id: string | null }>(
    "submit_deliverable_version", { submitted_id: deliverableId, video_key: videoAssetId },
  );
  if (outcome === "not_found") throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  if (outcome === "not_open") throw new ApiError(409, "deliverable_not_open", "Esta Entrega no admite un video ahora.");
  if (outcome === "no_rounds") {
    throw new ApiError(409, "revision_rounds_exhausted", "Esta Entrega ya no tiene más rondas de cambios.");
  }
  return readVersion(db, version_id!);
}

const publicationRefusals: Record<string, ApiError> = {
  invalid_account: new ApiError(400, "invalid_social_account_id", "Elige una de tus cuentas de la lista."),
  invalid_platform: new ApiError(400, "invalid_platform", "La cuenta y el enlace tienen que ser de la misma red."),
  invalid_published_at: new ApiError(400, "invalid_published_at", "La fecha de publicación no puede ser futura ni anterior al inicio del Contrato."),
  already_published: new ApiError(409, "deliverable_already_published", "Esta Entrega ya tiene una Publicación."),
  not_open: new ApiError(409, "deliverable_not_open", "Esta Entrega no admite una Publicación ahora."),
  post_recorded: new ApiError(409, "post_already_recorded", "Ese video ya está registrado en otra Entrega."),
};

/** Records the Publication of a Canvas deliverable of the calling Creator and leaves it submitted. */
export async function recordPublication(
  session: Session,
  deliverableId: string,
  input: {
    social_account_id: string;
    platform: string;
    url: string;
    external_post_id: string;
    published_at: string;
  },
) {
  const { db, userId } = session;
  const target = isUuid(deliverableId) ? queryData(await db.from("deliverables")
    .select("id,contracts!inner(creator_id,creators!inner(user_id))").eq("id", deliverableId)
    .eq("contracts.creators.user_id", userId).maybeSingle()) : null;
  if (!target) throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  const { creator_id } = (target as unknown as { contracts: { creator_id: string } }).contracts;
  const [{ outcome, publication_id }] = await callServer<{ outcome: string; publication_id: string | null }>(
    "record_deliverable_publication", {
      recorded_id: deliverableId, owner_id: creator_id, account_id: input.social_account_id,
      post_platform: input.platform, post_url: input.url, post_external_id: input.external_post_id,
      posted_at: input.published_at,
    },
  );
  if (outcome === "not_found") throw new ApiError(404, "deliverable_not_found", "No encontramos esa Entrega.");
  if (outcome !== "saved") {
    const refusal = publicationRefusals[outcome];
    if (!refusal) throw new Error(`Unexpected publication outcome: ${outcome}`);
    throw refusal;
  }
  const publication = queryData(await db.from("publications").select(publicationFields)
    .eq("id", publication_id).maybeSingle());
  if (!publication) throw new Error(`Publication ${publication_id} was not found after saving it.`);
  return publication;
}

const decisionRefusals: Record<string, [code: string, message: string]> = {
  already_decided: ["already_decided", "Esta Versión ya tiene una decisión."],
  not_waiting: ["version_not_waiting", "Esta Versión no espera una decisión."],
  no_rounds: ["revision_rounds_exhausted", "Esta Entrega ya no tiene más rondas de cambios."],
};

/** Records the Brand's decision on a version, only once, and moves its deliverable. */
export async function decideDeliverableVersion(
  session: Session,
  versionId: string,
  decision: { decision: "approved" | "changes_requested"; decision_comment: string | null },
) {
  const { db, userId } = session;
  const target = isUuid(versionId) ? queryData(await db.from("deliverable_versions")
    .select("id,deliverables!inner(contracts!inner(brand_id))").eq("id", versionId).maybeSingle()) : null;
  if (!target) throw new ApiError(404, "version_not_found", "No encontramos esa Versión.");
  const { brand_id } = (target as unknown as { deliverables: { contracts: { brand_id: string } } }).deliverables.contracts;
  if (!await findMember(db, brand_id, userId)) {
    throw new ApiError(404, "version_not_found", "No encontramos esa Versión.");
  }
  const [{ outcome }] = await callServer<{ outcome: string }>("decide_deliverable_version", {
    decided_id: versionId, decider_id: userId, version_decision: decision.decision,
    version_comment: decision.decision_comment,
  });
  if (outcome === "not_found") throw new ApiError(404, "version_not_found", "No encontramos esa Versión.");
  if (outcome !== "saved") throw new ApiError(409, ...decisionRefusals[outcome]);
  return readVersion(db, versionId);
}

// Without who raised or resolved an Objection. Its deliverables come by sequence.
const objectionFields = "id,period_id,reason_code,description,status,created_at,resolved_at,resolution_note," +
  "deliverables:objection_deliverables(deliverable_id,upheld,deliverables(sequence))";

type ObjectionRow = Omit<Objection, "deliverables"> & {
  deliverables: { deliverable_id: string; upheld: boolean | null; deliverables: { sequence: number } }[];
};

const objectionOf = ({ deliverables, ...objection }: ObjectionRow): Objection => ({
  ...objection,
  deliverables: deliverables.toSorted((a, b) => a.deliverables.sequence - b.deliverables.sequence)
    .map(({ deliverable_id, upheld }) => ({ deliverable_id, upheld })),
});

// Without frozen_until_limit, which is an internal limit.
// objections.period_id is unique, so the embedded Objection is one object, not a list.
const periodFields = "id,period_kind,sequence,starts_on,ends_on,status,agreed_pay_cents,validated_pay_cents," +
  "validated_at,objection_deadline,settled_at,holdback_release_due_on,created_at,updated_at," +
  `objection:objections(${objectionFields})`;

/** The periods of a contract, in order, each with its Objection or null. */
export async function listPeriods(db: Session["db"], contractId: string) {
  const { id } = await readContract(db, contractId);
  const rows = queryData(await db.from("periods").select(periodFields).eq("contract_id", id).order("sequence"));
  return (rows as unknown as { objection: ObjectionRow | null }[])
    .map(({ objection, ...period }) => ({ ...period, objection: objection && objectionOf(objection) }));
}

const breakdownFields = "id,period_id,kind,currency,total_cents,created_at," +
  "lines:breakdown_lines(line_type,breakdown_line_types(name),rate,base_cents,amount_cents,position)";

type BreakdownRow = {
  id: string;
  period_id: string;
  kind: string;
  currency: string;
  total_cents: number;
  created_at: string;
  lines: {
    line_type: string;
    breakdown_line_types: { name: string };
    rate: number | null;
    base_cents: number | null;
    amount_cents: number;
    position: number;
  }[];
};

const breakdownOf = ({ lines, ...breakdown }: BreakdownRow) => ({
  ...breakdown,
  lines: lines.toSorted((a, b) => a.position - b.position)
    .map(({ line_type, breakdown_line_types, rate, base_cents, amount_cents, position }) => ({
      line_type, name: breakdown_line_types.name, rate, base_cents, amount_cents, position,
    })),
});

/** The current Breakdown the caller can see: the charge for the Brand, the settlement for the Creator. */
export async function readBreakdown(db: Session["db"], periodId: string) {
  const periodNotFound = () => new ApiError(404, "period_not_found", "No encontramos ese Periodo.");
  if (!isUuid(periodId)) throw periodNotFound();
  // Whoever is on both sides of the Contract sees two; the charge comes first.
  const row = queryData(await db.from("current_breakdowns").select(breakdownFields)
    .eq("period_id", periodId).order("kind").limit(1).maybeSingle());
  if (row) return breakdownOf(row as unknown as BreakdownRow);
  // Row policies hide Periods from anyone who is not a party, and hide the other
  // side's Breakdown, so a missing Breakdown here may only mean there is none yet.
  const period = queryData(await db.from("periods").select("id").eq("id", periodId).maybeSingle());
  if (!period) throw periodNotFound();
  throw new ApiError(404, "breakdown_not_found", "Este Periodo todavía no tiene Desglose.");
}

const objectionRefusals: Record<string, ApiError> = {
  already_objected: new ApiError(409, "period_already_objected", "Este Periodo ya tiene una Objeción."),
  not_validated: new ApiError(409, "period_not_validated", "Este Periodo todavía no se valida."),
  window_closed: new ApiError(409, "objection_window_closed", "El plazo para objetar ya venció."),
  invalid_reason: new ApiError(400, "invalid_reason_code", "Ese motivo no es de este tipo de Periodo."),
  invalid_deliverables: new ApiError(400, "invalid_deliverable_ids",
    "Nombra solo Entregas válidas de este Periodo o, en un bono, de las semanas de su Contrato."),
};

/** Objects to a validated Period as a Member of its Brand. Only once, within its deadline. */
export async function raiseObjection(
  session: Session,
  periodId: string,
  objection: { reason_code: ObjectionReason; description: string; deliverable_ids: string[] },
) {
  const { db, userId } = session;
  const periodNotFound = () => new ApiError(404, "period_not_found", "No encontramos ese Periodo.");
  const target = isUuid(periodId) ? queryData(await db.from("periods")
    .select("id,contracts!inner(brand_id)").eq("id", periodId).maybeSingle()) : null;
  if (!target) throw periodNotFound();
  const { brand_id } = (target as unknown as { contracts: { brand_id: string } }).contracts;
  if (!await findMember(db, brand_id, userId)) throw periodNotFound();
  const [{ outcome, objection_id }] = await callServer<{ outcome: string; objection_id: string | null }>(
    "raise_objection", {
      objected_id: periodId, raiser_id: userId, objection_reason: objection.reason_code,
      objection_description: objection.description, delivery_ids: objection.deliverable_ids,
    },
  );
  if (outcome === "not_found") throw periodNotFound();
  if (outcome !== "saved") {
    const refusal = objectionRefusals[outcome];
    if (!refusal) throw new Error(`Unexpected objection outcome: ${outcome}`);
    throw refusal;
  }
  const row = queryData(await db.from("objections").select(objectionFields).eq("id", objection_id).maybeSingle());
  if (!row) throw new Error(`Objection ${objection_id} was not found after saving it.`);
  return objectionOf(row as unknown as ObjectionRow);
}

const acceptRefusals: Record<string, [code: string, message: string]> = {
  brand_not_active: ["brand_not_active", "La Marca tiene que estar activa para contratar."],
  creator_suspended: ["creator_suspended", "Esa Creadora está suspendida y no puede tomar Contratos."],
};

/** Accepts the Price of a candidacy: draws up the contract and its document. Returns its id. */
export async function acceptCandidacy(candidacyId: string) {
  const [found] = await callServer<{ draft: ContractDraft } | undefined>("contract_draft", { drafted_id: candidacyId });
  if (!found) throw candidacyChanged();
  const { draft } = found;
  const contractId = randomUUID();
  const documentId = randomUUID();
  const document_key = fileKey(documentFolder(contractId), documentId);
  const content = Buffer.from(writeContract(await readLegalText(draft.template), contractId, draft));
  const digest = createHash("sha256").update(content).digest();
  // Saved first: a contract never points to a missing file. If it is refused, only the file is left.
  await saveFile(document_key, content, {
    contentType: "text/plain; charset=utf-8", checksum: digest.toString("base64"),
  });
  const [{ outcome }] = await callServer<{ outcome: string }>("accept_candidacy", {
    accepted_id: candidacyId, seen_draft: draft, new_contract_id: contractId,
    document_id: documentId, document_key, document_sha256: digest.toString("hex"),
  });
  if (outcome === "changed") throw candidacyChanged();
  if (outcome !== "saved") throw new ApiError(409, ...acceptRefusals[outcome]);
  return contractId;
}

const signRefusals: Record<string, [code: string, message: string]> = {
  not_pending: ["contract_not_pending", "Este Contrato ya no espera firmas."],
  already_signed: ["already_signed", "Tu parte ya firmó este Contrato."],
  brand_not_active: ["brand_not_active", "La Marca tiene que estar activa para firmar."],
  subscription_not_current: ["subscription_not_current", "La Suscripción de la Marca no está al corriente."],
  contract_after_subscription: ["contract_after_subscription", "El Contrato terminaría después de la Suscripción de la Marca."],
  brand_limit_reached: ["active_contract_limit_reached", "La Marca llegó al límite de Contratos activos de su Plan."],
  creator_suspended: ["creator_suspended", "La Creadora no puede tomar Contratos nuevos por ahora."],
  creator_limit_reached: ["creator_contract_limit_reached", "La Creadora llegó al tope de Contratos activos de su Nivel."],
  creator_not_ready: ["creator_not_ready", "Para firmar necesitas tu perfil verificado y tu Cuenta de pago activa."],
};

/** The side of the contract that the caller signs for. A Member needs contracts.sign. */
async function signingParty({ db, userId }: Session, contract: { brand_id: string; creator_id: string }): Promise<Party> {
  const creator = queryData(await db.from("creators").select("id").eq("user_id", userId).maybeSingle());
  if (creator?.id === contract.creator_id) return "creator";
  requirePermission(await findMember(db, contract.brand_id, userId), "contracts.sign");
  return "brand";
}

/** Charges the Periods of a Classic Contract that just became active. A charge problem never fails the signature. */
async function chargeActivatedContract(db: Session["db"], contractId: string) {
  try {
    const periods = queryData(await db.from("periods").select("id,status")
      .eq("contract_id", contractId).order("sequence")) as { id: string; status: string }[];
    const first = periods.find(({ status }) => status === "scheduled");
    if (!first) return;
    const result = await chargePeriod(first.id, "automatic");
    if (result.outcome === "failed" || result.outcome === "no_card") {
      console.error("Could not charge Contract after signing", contractId, result);
    }
  } catch (error) {
    console.error("Could not charge Contract after signing", contractId, error);
  }
}

/** Signs for the caller's side. When both sides have signed, the contract becomes active. */
export async function signContract(
  session: Session,
  contractId: string,
  evidence: { signer_method: string; client_ip: string; client_agent: string },
) {
  const contract = await readContract(session.db, contractId);
  await markOverdue();
  const [{ outcome }] = await callServer<{ outcome: string }>("sign_contract", {
    signed_id: contract.id, signer_id: session.userId, signer_party: await signingParty(session, contract), ...evidence,
  });
  if (outcome !== "saved") throw new ApiError(409, ...signRefusals[outcome]);
  const signed = await readContract(session.db, contract.id);
  const { status, kind } = signed as unknown as { status: string; kind: string };
  if (status !== "active" || kind !== "classic") return signed;
  await chargeActivatedContract(session.db, signed.id);
  return readContract(session.db, signed.id);
}

/** Pays the failed charge of a Contract on-session, so 3D Secure can redirect through Stripe. */
export async function payContract(session: Session, contractId: string, origin: string) {
  const contract = await readContract(session.db, contractId);
  const member = await findMember(session.db, contract.brand_id, session.userId);
  if (!member) throw contractNotFound();
  requirePermission(member, "contracts.sign");
  const periods = queryData(await session.db.from("periods").select("id,status")
    .eq("contract_id", contract.id).order("sequence")) as { id: string; status: string }[];
  const failed = periods.find(({ status }) => status === "charge_failed");
  if (!failed) throw new ApiError(409, "charge_not_failed", "Este Contrato no tiene un cobro rechazado.");
  const result = await chargePeriod(failed.id, "brand", `${origin}/app/brand/contracts`);
  if (result.outcome === "paid") return { status: "paid" };
  if (result.outcome === "requires_action") return { status: "requires_action", url: result.url };
  if (result.outcome === "failed") {
    throw new ApiError(402, "payment_failed", "El banco rechazó el cobro. Prueba con otra tarjeta.");
  }
  if (result.outcome === "no_card") throw noCard(409);
  if (result.outcome === "processing") return { status: "requires_action", url: null };
  throw new ApiError(409, "charge_not_failed", "Este Contrato no tiene un cobro pendiente.");
}
