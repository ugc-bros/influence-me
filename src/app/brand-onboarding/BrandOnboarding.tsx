"use client";

import { useState } from "react";
import Link from "next/link";
import { CreatorNotice } from "@/app/brand-profile/Brands";
import { BrandPage, loadBrands, type Loaded } from "@/components/BrandPage";
import { Notice } from "@/components/Notice";
import { callApi } from "@/lib/api-client";
import { draftOf, type Draft } from "@/lib/brand-onboarding";
import { OnboardingSteps } from "./OnboardingSteps";

const title = "Brand setup";

type Setup =
  | { kind: "creator" | "no-brand" | "not-owner" | "finished" }
  | { kind: "open"; brandId: string; step: string; saved: Draft };

async function loadSetup(): Promise<Loaded<Setup>> {
  const mine = await loadBrands();
  if (!mine.data) return mine;
  const { brands, isCreator } = mine.data;
  // The API decides who can answer. This only avoids a form that would be refused.
  const brand = brands.find(({ role }) => role === "owner");
  if (!brand) {
    if (brands.length) return { data: { kind: "not-owner" } };
    return { data: { kind: isCreator ? "creator" : "no-brand" } };
  }
  const { id, onboarding_step: step } = brand;
  if (!step) return { data: { kind: "finished" } };
  const answers = await callApi<Partial<Draft>>(`/api/v1/brands/${id}/onboarding`);
  if (!answers.data) return { code: answers.code };
  return { data: { kind: "open", brandId: id, step, saved: draftOf({ ...brand, ...answers.data }) } };
}

export function BrandOnboarding() {
  return (
    <BrandPage title={title} load={loadSetup}>
      {(setup) => <SetupView setup={setup} />}
    </BrandPage>
  );
}

function SetupView({ setup }: { setup: Setup }) {
  const [finished, setFinished] = useState(false);

  if (setup.kind === "creator") return <CreatorNotice title={title} />;
  if (setup.kind === "no-brand") {
    return (
      <Notice back title={title}>
        <p className="text-ink-muted">Create your brand first. Then we will ask what you need.</p>
        <Link href="/brand-profile" className="btn btn-accent">
          Create your brand
        </Link>
      </Notice>
    );
  }
  if (setup.kind === "not-owner") {
    return (
      <Notice back title={title}>
        <p className="text-ink-muted">Only the owner of a brand can set it up.</p>
        <Link href="/brand-profile" className="btn btn-secondary">
          See your brands
        </Link>
      </Notice>
    );
  }
  if (setup.kind !== "open" || finished) {
    return (
      <Notice back title="Your brand is already set up">
        <p className="text-ink-muted">You can change its details in your brand profile.</p>
        <Link href="/brand-profile" className="btn btn-accent">
          Open brand profile
        </Link>
      </Notice>
    );
  }
  // Steps slide in from the side. Clipping keeps a phone from scrolling sideways meanwhile.
  return (
    <div className="overflow-x-clip">
      <OnboardingSteps {...setup} onFinished={() => setFinished(true)} />
    </div>
  );
}
