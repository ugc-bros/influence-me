import Link from "next/link";

export default function ProfileNotFound() {
  return (
    <section className="card mx-auto my-12 max-w-lg space-y-4 p-8">
      <h1 className="font-display text-2xl font-bold text-ink">Profile unavailable</h1>
      <p className="text-ink-muted">This link doesn’t lead to a public portfolio.</p>
      <Link className="btn btn-primary" href="/creators">Browse creators</Link>
    </section>
  );
}
