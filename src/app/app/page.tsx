"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { readWorkspaceProfile } from "@/lib/workspace-preview";

export default function AppIndexPage() {
  const router = useRouter();

  useEffect(() => {
    const profile = readWorkspaceProfile();
    router.replace(profile.role === "creator" ? "/app/creator" : "/app/brand");
  }, [router]);

  return (
    <p role="status" className="text-sm text-ink-muted py-10">
      Opening your workspace...
    </p>
  );
}
