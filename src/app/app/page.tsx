"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { typesOf, workspacePath } from "@/lib/account-type";
import { meQuery } from "@/lib/api-client";
import { useAccount } from "@/lib/use-account";
import { readWorkspaceProfile } from "@/lib/workspace-preview";

export default function AppIndexPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const account = useAccount();
  const userId = account.kind === "signed-in" ? account.id : null;
  const demo = account.kind === "demo" || account.kind === "signed-out";
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (demo) router.replace(workspacePath([readWorkspaceProfile().role]));
    if (!userId) return;
    let current = true;
    queryClient.fetchQuery(meQuery(userId)).then(
      ({ data }) => {
        if (!current) return;
        if (data) router.replace(workspacePath(typesOf(data)));
        else setFailed(true);
      },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [demo, userId, queryClient, router]);

  if (account.kind === "error" || (userId && failed)) {
    return (
      <div className="space-y-3 py-10">
        <p role="alert" className="text-sm text-error">
          We could not load your account.
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <p role="status" className="text-sm text-ink-muted py-10">
      Opening your workspace...
    </p>
  );
}
