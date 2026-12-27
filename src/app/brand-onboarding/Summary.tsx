import Link from "next/link";
import type { RefObject } from "react";
import { options, steps, type Draft } from "@/lib/brand-onboarding";

type Props = {
  heading: RefObject<HTMLHeadingElement | null>;
  saved: Draft;
  unsaved: typeof steps;
  onEdit: (index: number) => void;
};

const nameOf = (field: keyof typeof options, key: string) =>
  options[field].find(([option]) => option === key)?.[1] ?? key;

/** What each step saved, one line per answer. */
function linesOf({ key }: (typeof steps)[number], saved: Draft) {
  if (key === "goal" || key === "experience") return [nameOf(key, saved[key])];
  if (key === "website") return [saved.website_url];
  if (key === "research") return [saved.name, saved.category, saved.description];
  const ages = saved.target_age_ranges.map((age) => nameOf("target_age_ranges", age));
  return [ages.join(", "), saved.target_description];
}

/** The `plan` step until the campaign proposal exists: the answers, to check or change them. */
export function Summary({ heading, saved, unsaved, onEdit }: Props) {
  return (
    <>
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-3xl font-extrabold tracking-tight outline-none sm:text-4xl"
      >
        Your answers are saved
      </h1>
      <p className="mt-3 text-ink-muted">
        Campaign proposals are not available yet. Meanwhile, you can create a campaign yourself.
      </p>
      {unsaved.length > 0 && (
        <p role="status" className="mt-4 rounded-md bg-pending-bg px-3 py-2 text-sm text-pending">
          You have changes you have not saved in:{" "}
          {unsaved.map(({ name }) => name.toLowerCase()).join(", ")}. Open it and press Save to keep
          them.
        </p>
      )}
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {steps.map((step, index) => {
          const lines = linesOf(step, saved).filter(Boolean);
          return (
            <li key={step.key} className="flex items-start gap-3 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-sm text-ink-muted">{step.name}</h2>
                {lines.map((line, i) => (
                  <p key={i} className="mt-1 whitespace-pre-line break-words font-medium">
                    {line}
                  </p>
                ))}
                {!lines.length && <p className="mt-1 text-ink-muted">Not added yet</p>}
              </div>
              <button
                type="button"
                onClick={() => onEdit(index)}
                aria-label={`Edit ${step.name.toLowerCase()}`}
                className="btn px-3 text-action"
              >
                Edit
              </button>
            </li>
          );
        })}
      </ul>
      <Link href="/app/brand/campaigns/new" className="btn btn-accent mt-8 w-full sm:w-auto">
        Create a campaign
      </Link>
    </>
  );
}
