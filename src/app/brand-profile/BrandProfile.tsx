"use client";

import { useEffect } from "react";
import { BrandPage, loadBrands } from "@/components/BrandPage";
import { Brands } from "./Brands";
import { rememberReferral } from "./referral";

export function BrandProfile({ referral }: { referral: string }) {
  useEffect(() => {
    if (referral) rememberReferral(referral);
  }, [referral]);

  return (
    <BrandPage title="Brand profile" load={loadBrands}>
      {({ brands, isCreator }) => (
        <Brands initial={brands} isCreator={isCreator} referral={referral} />
      )}
    </BrandPage>
  );
}
