"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { AccountLink } from "@/components/AccountLink";
import { Notice } from "@/components/Notice";
import { countryName, type Brand } from "@/lib/brand-form";
import { BrandEditor } from "./BrandEditor";

const createHref = "/onboarding?role=brand";

type Props = { initial: Brand[]; isCreator: boolean };

/** The brand the person owns, and the ones they only belong to. A brand is created in the onboarding. */
export function Brands({ initial, isCreator }: Props) {
  // The API decides who can change a brand. This only avoids a form that would be refused.
  const [owned, setOwned] = useState(initial.find(({ role }) => role === "owner"));
  const others = initial.filter(({ role }) => role !== "owner");
  const [unsaved, setUnsaved] = useState(false);
  const [status, setStatus] = useState("");
  // Saving closes the form and shows what was saved.
  const [closed, setClosed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const empty = !initial.length && !isCreator;

  // What had the focus goes away with each view, so the focus needs a new place.
  const id = owned?.id;
  const view = `${id} ${closed}`;
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current !== view) heading.current?.focus();
    shown.current = view;
  }, [view]);

  useEffect(() => {
    if (empty) router.replace(createHref);
  }, [empty, router]);

  if (empty) {
    return (
      <Notice title="Create your brand">
        <p role="status" className="text-ink-muted">Opening your brand setup...</p>
      </Notice>
    );
  }
  if (!initial.length) {
    return (
      <Notice back title="Brand profile">
        <p className="text-ink-muted">
          This account is a creator&apos;s. To create a brand, sign out and sign in with another email.
        </p>
      </Notice>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-10 sm:px-6 sm:pt-14">
      <AccountLink unsaved={unsaved} />
      <h1
        ref={heading}
        tabIndex={-1}
        className="scroll-mt-32 text-3xl font-extrabold tracking-tight outline-none sm:text-4xl"
      >
        {owned ? "Your brand" : "Your brands"}
      </h1>
      {owned && !closed && <p className="mt-3 text-ink-muted">Keep these details up to date.</p>}
      <div role="status">
        {status && (
          <p className="mt-5 flex gap-2 rounded-md bg-paid-bg px-4 py-3 font-medium text-paid">
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            {status}
          </p>
        )}
      </div>

      {owned?.onboarding_step && (
        <section aria-labelledby="setup" className="card mt-6 space-y-3 p-5">
          <h2 id="setup" className="font-bold">
            Finish setting up your brand
          </h2>
          <p className="text-sm text-ink-muted">
            A few questions about what you are looking for. You can stop and continue later.
          </p>
          <Link
            href={createHref}
            className="btn btn-primary"
            onNavigate={(event) => {
              if (unsaved && !window.confirm("Leave without saving your changes?"))
                event.preventDefault();
            }}
          >
            Continue setup
          </Link>
        </section>
      )}

      {owned && closed && (
        <div className="mt-6 space-y-6">
          <BrandDetails brand={owned} />
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="btn btn-accent">
              Back to my account
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setClosed(false);
                setStatus("");
              }}
            >
              Edit details
            </button>
          </div>
        </div>
      )}
      {owned && !closed && (
        <BrandEditor
          key={id}
          brand={owned}
          onEdit={(changed) => {
            setUnsaved(changed);
            setStatus("");
          }}
          onSaved={(brand) => {
            setUnsaved(false);
            setStatus("Your changes were saved.");
            setClosed(true);
            setOwned(brand);
          }}
        />
      )}

      {others.length > 0 && (
        <section className="mt-10" aria-label="Brands you belong to">
          {owned && <h2 className="font-bold">Brands you belong to</h2>}
          <ul className="mt-3 space-y-3">
            {others.map((brand) => (
              <li key={brand.id}>
                <BrandDetails brand={brand} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-muted">Only the owner of a brand can change it.</p>
        </section>
      )}
      {!owned && !isCreator && (
        <Link href={createHref} className="btn btn-secondary mt-6">
          Create your own brand
        </Link>
      )}
    </div>
  );
}

function BrandDetails({ brand }: { brand: Brand }) {
  const rows = [
    ["Website", brand.website_url],
    ["Category", brand.category],
    ["Description", brand.description],
    ["Country", countryName(brand.country)],
    ["Currency", brand.charge_currency],
  ];
  return (
    <article className="card p-5">
      <h2 className="break-words text-lg font-bold">{brand.name}</h2>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-3">
            <dt className="w-20 shrink-0 text-ink-muted">{label}</dt>
            <dd className="min-w-0 break-words">{value ?? "Not added yet"}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
