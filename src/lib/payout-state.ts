import type { Text } from "./creator-onboarding";

/** What GET /api/v1/me/payout-account answers. */
export type PayoutAccount = {
  details_submitted: boolean;
  transfers_status: "active" | "inactive" | "pending";
  payouts_enabled: boolean;
  requirements_currently_due: string[];
  requirements_past_due: string[];
  requirements_deadline: string | null;
  synced_at: string;
};

export type PayoutState = "missing" | "incomplete" | "action" | "review" | "ready";

/** Where the creator is with their payout account. Null when they have not opened it. */
export function payoutStateOf(account: PayoutAccount | null): PayoutState {
  if (!account) return "missing";
  if (!account.details_submitted) return "incomplete";
  if (account.requirements_currently_due.length || account.requirements_past_due.length) return "action";
  return account.transfers_status === "active" && account.payouts_enabled ? "ready" : "review";
}

/** Each state: its title, its label, what it means and, if the creator has something to do, the button. */
export const payoutTexts: Record<PayoutState, { title: Text; label?: Text; body: Text; action?: Text }> = {
  missing: {
    title: ["Set up your payout account", "Configura tu cuenta de pago"],
    body: ["You need it to sign contracts and get paid. Stripe asks for your details and keeps them.",
      "La necesitas para firmar contratos y cobrar. Stripe te pide tus datos y los guarda."],
    action: ["Set up with Stripe", "Configurar con Stripe"],
  },
  incomplete: {
    title: ["Finish your payout account", "Termina tu cuenta de pago"],
    label: ["Incomplete", "Incompleta"],
    body: ["You started the setup in Stripe but did not finish it.", "Empezaste el registro en Stripe, pero no lo terminaste."],
    action: ["Continue in Stripe", "Continuar en Stripe"],
  },
  action: {
    title: ["Stripe needs more information", "Stripe necesita más datos"],
    label: ["Action needed", "Faltan datos"],
    body: ["Complete it so that you can keep getting paid.", "Complétalos para poder seguir cobrando."],
    action: ["Complete in Stripe", "Completar en Stripe"],
  },
  review: {
    title: ["Stripe is reviewing your account", "Stripe está revisando tu cuenta"],
    label: ["In review", "En revisión"],
    body: ["You do not have to do anything for now.", "Por ahora no tienes que hacer nada."],
  },
  ready: {
    title: ["Stripe account connected", "Cuenta de Stripe conectada"],
    label: ["Active", "Activa"],
    body: ["Your payouts will go to the bank account you gave Stripe.", "Tus pagos llegarán a la cuenta de banco que diste en Stripe."],
  },
};
