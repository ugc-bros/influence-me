import type { Metadata } from "next";
import { CreatorProfile } from "./CreatorProfile";

export const metadata: Metadata = { title: "Creator profile · Onset", robots: { index: false } };

export default function CreatorProfilePage() {
  return <CreatorProfile />;
}
