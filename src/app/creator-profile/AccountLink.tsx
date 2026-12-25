import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** The way out to the account page. It asks first when something would be lost. */
export function AccountLink({ unsaved = false }: { unsaved?: boolean }) {
  return (
    <Link href="/login" className="-ml-1 mb-4 inline-flex min-h-10 items-center gap-1.5 px-1 text-sm font-medium text-ink-muted hover:text-ink"
      onNavigate={(event) => { if (unsaved && !window.confirm("Leave without saving your changes?")) event.preventDefault(); }}>
      <ArrowLeft className="size-4" aria-hidden="true" />My account
    </Link>
  );
}
