"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Problem } from "@/app/onboarding/CreatorFields";
import { Loading } from "@/app/onboarding/CreatorParts";
import { initialsOf, nicheOptions } from "@/app/onboarding/creator-options";
import type { Loaded } from "@/components/BrandPage";
import { TierBadge } from "@/components/UiBadges";
import { callApi } from "@/lib/api-client";
import { pesos } from "@/lib/brand-onboarding";
import type { Campaign } from "@/lib/campaign-form";
import type { Text } from "@/lib/creator-onboarding";
import type { CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import type { ListedCreator } from "@/lib/listed-creators";
import rows from "../AssignCreator.module.css";
import hub from "./hub.module.css";

type Candidacy = {
  id: string;
  origin: "application" | "invitation";
  status: keyof typeof statuses;
  proposed_amount_cents: number | null;
  creator: { id: string; username: string; display_name: string; level: CreatorTier };
};

const statuses = {
  invited: ["Invited, waiting for their price", "Invitado, falta su precio"],
  pending: ["Waiting for your answer", "Espera tu respuesta"],
  accepted: ["Accepted", "Aceptada"],
  declined: ["Declined", "Rechazada"],
  expired: ["Expired", "Vencida"],
  withdrawn: ["Withdrawn", "Retirada"],
  contracted: ["With a contract", "Con contrato"],
} satisfies Record<string, Text>;

const refusals: Record<string, Text> = {
  creator_not_found: ["That creator is no longer available.", "Ese creador ya no está disponible."],
  creator_below_min_level: ["That creator does not reach the minimum level of the campaign.", "Ese creador no llega al nivel mínimo de la campaña."],
  candidacy_exists: ["That creator already applied or was invited to this campaign.", "Ese creador ya se postuló o ya fue invitado a esta campaña."],
  daily_invitation_limit_reached: ["You reached the invitations of your plan for today. Try again tomorrow.", "Llegaste a las invitaciones de tu plan por hoy. Intenta de nuevo mañana."],
  brand_not_active: ["Your brand has to be active to do this.", "Tu marca tiene que estar activa para hacer esto."],
  creator_suspended: ["That creator is suspended and cannot take contracts.", "Ese creador está suspendido y no puede tomar contratos."],
  subscription_not_current: ["Your subscription is not up to date.", "Tu suscripción no está al corriente."],
  campaign_not_published: ["Only a published campaign takes invitations.", "Solo una campaña publicada recibe invitaciones."],
  permission_required: ["Your role in the brand does not allow this.", "Tu rol en la marca no permite esto."],
  not_your_turn: ["This one waits for the creator's answer.", "Esta espera la respuesta del creador."],
  not_initiator: ["Only the creator can withdraw their application.", "Solo el creador puede retirar su postulación."],
  candidacy_not_waiting: ["This one no longer waits for an answer.", "Esta ya no espera respuesta."],
  candidacy_changed: ["It changed while you answered. Check it and try again.", "Cambió mientras respondías. Revísala e intenta de nuevo."],
};
const refusalOf = (code: string): Text =>
  refusals[code] ?? ["We could not save the change. Please try again.", "No pudimos guardar el cambio. Inténtalo de nuevo."];

const answers = {
  decline: { label: ["Decline", "Rechazar"], ask: ["Decline the price of", "¿Rechazar el precio de"], done: ["Declined", "Rechazada"] },
  withdraw: { label: ["Withdraw", "Retirar"], ask: ["Withdraw the invitation to", "¿Retirar la invitación a"], done: ["Invitation withdrawn", "Invitación retirada"] },
} satisfies Record<string, Record<string, Text>>;

const failed = () => ({ data: undefined, code: "internal" });

/** Who applied or was invited to a campaign that is no longer a draft, and the creators it can still invite. */
export function CampaignCandidacies({ campaign }: { campaign: Campaign }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const path = `/api/v1/campaigns/${campaign.id}`;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["campaign-candidacies", campaign.id],
    queryFn: (): Promise<Loaded<{ candidacies: Candidacy[] }>> => callApi<{ candidacies: Candidacy[] }>(`${path}/candidacies`).catch(failed),
    // Read again on each visit, but never while someone is writing.
    staleTime: Infinity,
    gcTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Text>();
  const candidacies = data?.data?.candidacies;

  /** Sends one change and reads the list again, whatever the answer. */
  async function send(url: string, body: object | undefined, done: string) {
    if (busy) return;
    setBusy(true);
    setRefused(undefined);
    const result = await callApi(url, body, "POST").catch(failed);
    if (result.code) setRefused(refusalOf(result.code));
    else toast.success(done);
    await refetch();
    setBusy(false);
  }

  function accept({ id, creator, proposed_amount_cents }: Candidacy) {
    const price = pesos(proposed_amount_cents ?? 0, lang);
    const question = es
      ? `¿Aceptar el precio de ${creator.display_name}, ${price}? Se redactará el contrato para que lo firmen las dos partes y no podrás deshacerlo.`
      : `Accept the price of ${creator.display_name}, ${price}? The contract will be drawn up for both sides to sign, and you cannot undo it.`;
    if (window.confirm(question)) send(`/api/v1/candidacies/${id}/accept`, undefined, es ? "Contrato listo para firmar" : "Contract ready to sign");
  }

  function answer(action: keyof typeof answers, { id, creator }: Candidacy) {
    const { ask, done } = answers[action];
    const question = `${ask[lang]} ${creator.display_name}?${es ? " No podrás invitarlo de nuevo a esta campaña." : " You cannot invite them to this campaign again."}`;
    if (window.confirm(question)) send(`/api/v1/candidacies/${id}/${action}`, undefined, done[lang]);
  }

  if (!candidacies) {
    return <Loading code={isFetching ? undefined : data?.code} what={["the creators", "los creadores"]} onRetry={() => refetch()} />;
  }
  const waiting = ({ status }: Candidacy) => status === "invited" || status === "pending";

  return (
    <>
      {candidacies.length === 0 && (
        <p className={hub.muted}>{es ? "Todavía nadie se postuló ni fue invitado." : "Nobody has applied or been invited yet."}</p>
      )}
      {candidacies.length > 0 && (
        <ul className={rows.creators}>
          {candidacies.map((candidacy) => {
            const { id, creator, origin, status, proposed_amount_cents } = candidacy;
            return (
              <li key={id} className={`${rows.creator} ${rows.answers}`}>
                <span className={rows.avatar} aria-hidden="true">{initialsOf(creator.display_name)}</span>
                <span className={rows.creatorText}>
                  <span className={rows.creatorName}><strong>{creator.display_name}</strong><TierBadge tier={creator.level} /></span>
                  <span>@{creator.username} · {origin === "invitation" ? (es ? "Invitación" : "Invitation") : es ? "Postulación" : "Application"}</span>
                  {/* The price is never cut short. */}
                  <span style={{ whiteSpace: "normal" }}>
                    {statuses[status][lang]}
                    {proposed_amount_cents !== null && ` · ${es ? "Su precio" : "Their price"}: ${pesos(proposed_amount_cents, lang)}`}
                  </span>
                </span>
                {status === "pending" && (
                  <button type="button" className={hub.blueBtn} disabled={busy} aria-label={`${es ? "Aceptar" : "Accept"} ${creator.display_name}`}
                    onClick={() => accept(candidacy)}>{es ? "Aceptar" : "Accept"}</button>
                )}
                {(status === "accepted" || status === "contracted") && (
                  <Link href="/app/brand/contracts" className={hub.quietBtn} aria-label={`${es ? "Ver el contrato de" : "See the contract of"} ${creator.display_name}`}>
                    {es ? "Ver contrato" : "See contract"}
                  </Link>
                )}
                {status === "pending" && (
                  <button type="button" className={hub.quietBtn} disabled={busy} aria-label={`${answers.decline.label[lang]} ${creator.display_name}`}
                    onClick={() => answer("decline", candidacy)}>{answers.decline.label[lang]}</button>
                )}
                {origin === "invitation" && waiting(candidacy) && (
                  <button type="button" className={hub.quietBtn} disabled={busy} aria-label={`${answers.withdraw.label[lang]} ${creator.display_name}`}
                    onClick={() => answer("withdraw", candidacy)}>{answers.withdraw.label[lang]}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Problem of={refused} />
      {campaign.status === "published" && (
        <Invite brandId={campaign.brand_id} taken={candidacies.map(({ creator }) => creator.id)} busy={busy}
          onInvite={({ id, display_name }) => send(`${path}/invitations`, { creator_id: id }, `${es ? "Invitaste a" : "You invited"} ${display_name}`)} />
      )}
    </>
  );
}

/** Looks for creators by name and invites one at a time. `taken` are the ones already in the campaign. */
function Invite({ brandId, taken, busy, onInvite }: {
  brandId: string;
  taken: string[];
  busy: boolean;
  onInvite: (creator: ListedCreator) => void;
}) {
  const es = useLocale()[0] === "es";
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["listed-creators", brandId, query],
    queryFn: (): Promise<Loaded<{ creators: ListedCreator[] }>> =>
      callApi<{ creators: ListedCreator[] }>(`/api/v1/brands/${brandId}/creators?${new URLSearchParams({ search: query })}`).catch(failed),
  });
  const creators = data?.data?.creators.filter(({ id }) => !taken.includes(id));
  const label = es ? "Buscar creadores para invitar, por nombre o usuario" : "Search creators to invite, by name or username";

  return (
    <div className="grid gap-3">
      <h3 className="text-sm font-semibold">{es ? "Invitar a un creador" : "Invite a creator"}</h3>
      <input type="search" aria-label={label} placeholder={es ? "Nombre o usuario" : "Name or username"} autoComplete="off" maxLength={80}
        value={search} onChange={({ target }) => setSearch(target.value)} className={rows.input} />
      {!creators && <Loading code={isFetching ? undefined : data?.code} what={["the creators", "los creadores"]} onRetry={() => refetch()} />}
      {creators && (
        <>
          <p role="status" className={creators.length ? "sr-only" : rows.note}>
            {creators.length
              ? `${creators.length} ${es ? "creadores" : "creators"}`
              : query
                ? es ? "Ningún creador por invitar coincide con tu búsqueda." : "No creators to invite match your search."
                : es ? "No hay más creadores por invitar." : "There are no more creators to invite."}
          </p>
          <ul className={rows.creators}>
            {creators.map((creator) => (
              <li key={creator.id} className={rows.creator}>
                <span className={rows.avatar} aria-hidden="true">{initialsOf(creator.display_name)}</span>
                <span className={rows.creatorText}>
                  <span className={rows.creatorName}><strong>{creator.display_name}</strong><TierBadge tier={creator.level} /></span>
                  <span>@{creator.username}</span>
                  <span>{nicheOptions(creator.niches, es).map(([, name]) => name).join(", ")}</span>
                </span>
                <button type="button" className={hub.blueBtn} disabled={busy} aria-label={`${es ? "Invitar a" : "Invite"} ${creator.display_name}`}
                  onClick={() => onInvite(creator)}>{es ? "Invitar" : "Invite"}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
