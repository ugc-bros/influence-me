// The text that both sides of a contract sign.

export type ContractDraft = {
  template: { id: string; file_key: string; sha256: string };
  brand_name: string;
  creator_name: string;
  creator_username: string;
  campaign_title: string;
  contract: {
    charge_currency: string;
    brand_fee_rate: number;
    creator_fee_rate: number;
    creator_fee_rate_without_rfc: number;
    processing_fee_rate: number;
    processing_fee_fixed_cents: number;
    vat_rate: number;
    holdback_rate: number;
  };
  classic: {
    video_count: number;
    price_per_video_cents: number;
    delivery_days: number;
    max_revision_rounds: number;
    usage_license_months: number;
    fixed_fee_cents: number;
  } | null;
  canvas: {
    months: number;
    monthly_base_cents: number;
    videos_per_month: number;
    cpm_cents: number;
    bonus_cap_cents: number;
    bonus_validation_days: number;
  } | null;
  add_ons: { name: string; rate: number; amount_cents: number }[];
  agreed_pay_cents: number;
};

const pesos = (cents: number) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;
const percent = (rate: number) => `${Number((rate * 100).toFixed(4))} %`;
/** What people wrote stays on its line, so it cannot pass for a clause. */
const line = (text: string) => text.replace(/\s+/g, " ").trim();

function terms({ classic, canvas, add_ons, agreed_pay_cents }: ContractDraft) {
  return [
    ...(classic ? [
      `Tipo: UGC clásico.`,
      `Videos: ${classic.video_count}, a ${pesos(classic.price_per_video_cents)} cada uno.`,
      `Plazo de entrega: ${classic.delivery_days} días.`,
      `Rondas de cambios por video: ${classic.max_revision_rounds}.`,
      `Licencia de uso: ${classic.usage_license_months} meses.`,
    ] : []),
    ...(canvas ? [
      `Tipo: Canvas.`,
      `Duración en meses de 30 días: ${canvas.months}.`,
      `Videos al mes: ${canvas.videos_per_month}. Pago base mensual: ${pesos(canvas.monthly_base_cents)}.`,
      `Bono por vistas: ${pesos(canvas.cpm_cents)} por cada mil vistas validadas, hasta ${pesos(canvas.bonus_cap_cents)}.`,
      `Las vistas se validan ${canvas.bonus_validation_days} días después del final.`,
    ] : []),
    ...add_ons.map(({ name, rate, amount_cents }) =>
      `Servicio adicional: ${name}, ${percent(rate)} del pago base, ${pesos(amount_cents)}.`),
    `Pago pactado a la Creadora: ${pesos(agreed_pay_cents)}, sin IVA y antes de comisiones.`,
  ].join("\n");
}

function fees({ contract, classic }: ContractDraft) {
  return [
    `Comisión a la Marca: ${percent(contract.brand_fee_rate)} del pago pactado.`,
    ...(classic?.fixed_fee_cents ? [`Cargo fijo a la Marca: ${pesos(classic.fixed_fee_cents)}.`] : []),
    `Procesamiento a la Marca: ${percent(contract.processing_fee_rate)} más ${pesos(contract.processing_fee_fixed_cents)} ${classic ? "por video" : "por cobro"}.`,
    `Comisión a la Creadora: ${percent(contract.creator_fee_rate)}, o ${percent(contract.creator_fee_rate_without_rfc)} sin RFC.`,
    `Reserva: ${percent(contract.holdback_rate)} del pago validado de la Creadora.`,
    `IVA: ${percent(contract.vat_rate)}. Moneda de cobro a la Marca: ${contract.charge_currency}.`,
  ].join("\n");
}

/** Fills in the template with what was agreed. */
export function writeContract(template: string, contractId: string, draft: ContractDraft) {
  const values: Record<string, string> = {
    brand: line(draft.brand_name),
    creator: `${line(draft.creator_name)} (@${draft.creator_username})`,
    campaign: line(draft.campaign_title),
    contract_id: contractId,
    terms: terms(draft),
    fees: fees(draft),
  };
  // One pass: what a value contains is never replaced again.
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    if (!(name in values)) throw new Error(`The contract template asks for ${name}, which does not exist.`);
    return values[name];
  });
}
