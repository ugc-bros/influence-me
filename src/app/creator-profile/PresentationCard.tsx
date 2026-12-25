import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { platforms, type Draft, type Key } from "./profile";
import { languages, states, steps } from "./steps";
import styles from "./creator-profile.module.css";

/** Without onPick the card only shows. */
type PartProps = { active?: Key; onPick?: (index: number) => void };

export const initialsOf = (draft: Pick<Draft, "display_name">) =>
  draft.display_name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join("").toUpperCase();

/** Stands where a value will go. */
const Blank = ({ width }: { width: string }) => <span className={`block h-3 rounded-full bg-line ${width}`} />;

/** A part of the card. It opens the step that fills it. */
function Part({ of, active, onPick, children }: PartProps & { of: Key; children: ReactNode }) {
  const index = steps.findIndex(({ key }) => key === of);
  const current = active === of;
  return (
    <button type="button" disabled={!onPick} onClick={() => onPick?.(index)} aria-current={current ? "step" : undefined}
      className={`group relative block w-full enabled:cursor-pointer rounded-md p-3 text-left transition-colors duration-150 ease-out motion-reduce:transition-none ${
        current ? "bg-action-tint" : "enabled:hover:bg-canvas"}`}>
      <span className="sr-only">Edit {steps[index].name}: </span>
      {children}
      {!current && onPick && <Pencil className="absolute right-3 top-3 size-3.5 text-action opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />}
    </button>
  );
}

export function PresentationCard({ draft, niches, active, onPick }: PartProps & { draft: Draft; niches: [string, string][] }) {
  const place = [states[draft.state], draft.languages.map((key) => languages[key]).join(", ")].filter(Boolean).join(" · ");
  const chosen = niches.filter(([id]) => draft.niches.includes(id));
  const accounts = draft.accounts.filter(({ handle }) => handle.trim());
  const part = { active, onPick };
  return (
    <article aria-label="Your creator card" className="overflow-hidden rounded-xl border border-line bg-surface shadow-float">
      <div className="h-20 bg-action" />
      <div className="space-y-1 px-2 pb-3">
        <div aria-hidden="true" className="relative z-10 -mt-9 ml-3 grid size-18 place-items-center rounded-full border-4 border-surface bg-lime font-display text-xl font-extrabold">
          {initialsOf(draft)}
        </div>
        <Part of="profile" {...part}>
          {draft.display_name.trim()
            ? <span className="block break-words font-display text-2xl font-extrabold leading-tight tracking-tight">{draft.display_name}</span>
            : <span className="block py-2"><Blank width="w-40" /></span>}
          {draft.username.trim()
            ? <span className="mt-0.5 block break-words text-sm text-ink-muted">@{draft.username.trim().toLowerCase()}</span>
            : <span className="mt-1.5 block"><Blank width="w-24" /></span>}
        </Part>
        <Part of="about" {...part}>
          {draft.tagline.trim() ? <span className="block break-words font-medium">{draft.tagline}</span> : <Blank width="w-56 max-w-full" />}
          {draft.bio.trim()
            ? <span className="mt-2 block whitespace-pre-line break-words text-sm leading-relaxed text-ink-body">{draft.bio}</span>
            : <span className="mt-3 block space-y-2"><Blank width="w-full" /><Blank width="w-2/3" /></span>}
          {place && <span className="mt-2.5 block text-[13px] text-ink-muted">{place}</span>}
        </Part>
        <Part of="niches" {...part}>
          <span className="flex flex-wrap gap-1.5">
            {chosen.map(([id, name]) => (
              <span key={id} className={`rounded-full px-2.5 py-1 text-[13px] font-medium text-action-strong transition-colors ${active === "niches" ? "bg-surface" : "bg-action-tint"} ${styles.pop}`}>{name}</span>
            ))}
            {!chosen.length && ["w-20", "w-28", "w-16"].map((width) => <span key={width} className={`h-7 rounded-full bg-line ${width}`} />)}
          </span>
        </Part>
        <Part of="accounts" {...part}>
          <span className="block space-y-1.5 text-sm">
            {accounts.map(({ platform, handle }, index) => (
              <span key={index} className="flex gap-2"><span className="w-20 shrink-0 font-semibold">{platforms[platform].name}</span>
                <span className="min-w-0 truncate text-ink-muted">@{handle.trim().replace(/^@/, "")}</span></span>
            ))}
            {!accounts.length && <><Blank width="w-44" /><Blank width="w-36" /></>}
          </span>
        </Part>
      </div>
    </article>
  );
}
