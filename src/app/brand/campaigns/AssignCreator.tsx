"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Search, Send } from "lucide-react";
import { nicheOptions } from "@/app/creator-profile/steps";
import { initialsOf } from "@/app/creator-profile/PresentationCard";
import { TierBadge } from "@/components/UiBadges";
import { callApi } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-form";
import type { Campaign } from "@/lib/campaigns";
import type { ListedCreator } from "@/lib/listed-creators";

const refusals: Record<string, string> = {
  already_assigned: "already has this brief.",
  creator_not_found: "is no longer available.",
};
const namesOf = (creators: ListedCreator[]) =>
  new Intl.ListFormat("en").format(creators.map(({ display_name }) => display_name));

type Found = { creators: ListedCreator[]; code?: undefined } | { creators?: undefined; code: string };

/** Sends the brief to one or more creators, chosen from a list. */
export function AssignCreator({ campaign }: { campaign: Campaign }) {
  const [brandId, setBrandId] = useState<string | null>(); // null when they have no brand
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Found>();
  const [chosen, setChosen] = useState<ListedCreator[]>([]);
  const [sent, setSent] = useState<ListedCreator[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    callApi<{ brands: Brand[] }>("/api/v1/me/brands")
      .catch(() => ({ data: undefined, code: "internal" }))
      .then(({ data, code }) => {
        if (!current) return;
        if (!data) return setFound({ code });
        const brand = data.brands.find(({ role }) => role === "owner") ?? data.brands[0];
        setBrandId(brand?.id ?? null);
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!brandId) return;
    let current = true;
    const timer = setTimeout(
      () => {
        const query = new URLSearchParams({ search, campaign_id: campaign.id });
        callApi<{ creators: ListedCreator[] }>(`/api/v1/brands/${brandId}/creators?${query}`)
          .catch(() => ({ data: undefined, code: "internal" }))
          .then(({ data, code }) => {
            if (current) setFound(data ?? { code });
          });
      },
      search ? 250 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [brandId, campaign.id, search, attempt]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !chosen.length) return;
    setBusy(true);
    const done: ListedCreator[] = [];
    const failed: string[] = [];
    // One at a time: when one fails, the others still get the brief.
    for (const creator of chosen) {
      const { data, code } = await callApi<{ id: string }>(
        `/api/v1/brands/${brandId}/assignments`,
        { campaign_id: campaign.id, creator_id: creator.id },
      ).catch(() => ({ data: undefined, code: "internal" }));
      if (data) done.push(creator);
      else failed.push(`${creator.display_name} ${refusals[code] ?? "did not get it. Try again."}`);
    }
    setBusy(false);
    setErrors(failed);
    setSent(done);
    setChosen(chosen.filter((creator) => !done.includes(creator)));
    // The list says again who has the brief.
    setAttempt(attempt + 1);
  }

  if (brandId === null) {
    return (
      <section className="space-y-3 border-t border-line pt-4">
        <h2 className="font-display text-lg font-bold">Send to creators</h2>
        <p>Create your brand to choose creators.</p>
        <Link className="btn btn-accent w-full" href="/brand-profile">
          Create your brand
        </Link>
      </section>
    );
  }
  return (
    <section className="space-y-3 border-t border-line pt-4" aria-labelledby="send-to">
      <h2 id="send-to" className="font-display text-lg font-bold">
        Send to creators
      </h2>
      <p className="text-xs text-ink-muted">
        They will see a copy of this brief. Your budget stays private.
      </p>
      <form onSubmit={send} className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search creators by name or username"
            placeholder="Name or username"
            autoComplete="off"
            maxLength={80}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              // Enter searches; it must not send the brief.
              if (event.key === "Enter") event.preventDefault();
            }}
            className="w-full rounded-full border border-line bg-surface py-2.5 pl-9 pr-3 text-base sm:text-sm"
          />
        </div>
        {!found && <p role="status">Loading creators...</p>}
        {found?.code !== undefined && (
          <div className="space-y-2">
            <p role="alert" className="text-error">
              We could not load the creators.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setFound(undefined);
                setAttempt(attempt + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {found?.creators && (
          <>
            <p role="status" className={found.creators.length ? "sr-only" : "text-ink-muted"}>
              {found.creators.length
                ? `${found.creators.length} creators`
                : search
                  ? "No creators match your search."
                  : "No creators are available yet."}
            </p>
            <fieldset disabled={busy} className="min-w-0">
              <legend className="sr-only">Creators</legend>
              <ul className="-mx-2 max-h-96 overflow-y-auto">
                {found.creators.map((creator) => (
                  <li key={creator.id}>
                    <CreatorRow
                      creator={creator}
                      checked={chosen.some(({ id }) => id === creator.id)}
                      onChange={(on) => {
                        setErrors([]);
                        setSent([]);
                        setChosen(
                          on ? [...chosen, creator] : chosen.filter(({ id }) => id !== creator.id),
                        );
                      }}
                    />
                  </li>
                ))}
              </ul>
            </fieldset>
          </>
        )}
        <div role="status">
          {sent.length > 0 && <p className="text-paid">Brief shared with {namesOf(sent)}.</p>}
        </div>
        {errors.length > 0 && (
          <ul role="alert" className="text-error">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        {chosen.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl bg-action p-3 text-white">
            <p className="min-w-0 flex-1 truncate font-semibold">{namesOf(chosen)}</p>
            <button
              type="submit"
              disabled={busy}
              className="btn min-h-10 shrink-0 bg-white px-4 py-2 text-action"
            >
              {busy ? "Sending..." : `Send (${chosen.length})`}
              <Send className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </form>
      <Link className="block font-semibold text-action" href="/deliverables/workspace">
        My assignments →
      </Link>
    </section>
  );
}

type RowProps = { creator: ListedCreator; checked: boolean; onChange: (on: boolean) => void };

function CreatorRow({ creator, checked, onChange }: RowProps) {
  const { display_name, username, level, niches, assigned } = creator;
  const topics = nicheOptions(niches).map(([, name]) => name);
  return (
    <label
      className={`flex items-center gap-3 rounded-lg px-2 py-2 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-action ${
        assigned ? "" : "cursor-pointer hover:bg-canvas has-checked:bg-action-tint"
      }`}
    >
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-lime font-display font-extrabold text-ink"
      >
        {initialsOf({ display_name })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{display_name}</span>
          <span className="shrink-0">
            <TierBadge tier={level} />
          </span>
        </span>
        <span className="block truncate text-xs text-ink-muted">@{username}</span>
        <span className="block truncate text-xs text-ink-muted">{topics.join(", ")}</span>
      </span>
      {assigned ? (
        <span className="shrink-0 text-xs font-semibold text-paid">Sent</span>
      ) : (
        <>
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink-faint text-transparent peer-checked:border-action peer-checked:bg-action peer-checked:text-white"
          >
            <Check className="size-4" strokeWidth={3} />
          </span>
        </>
      )}
    </label>
  );
}
