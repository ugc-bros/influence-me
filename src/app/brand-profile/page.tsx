import type { Metadata } from "next";
import { BrandProfile } from "./BrandProfile";

export const metadata: Metadata = { title: "Brand profile · Onset", robots: { index: false } };

type Props = { searchParams: Promise<{ ref?: string | string[] }> };

export default async function BrandProfilePage({ searchParams }: Props) {
  const { ref } = await searchParams;
  return <BrandProfile referral={typeof ref === "string" ? ref : ""} />;
}
