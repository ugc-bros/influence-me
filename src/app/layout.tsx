import type { Metadata } from "next";
import Image from "next/image";
import "./globals.css";
import { AccountGate } from "@/components/AccountGate";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  applicationName: "Onset",
  title: "Onset",
  description: "Find UGC creators, share campaign briefs and review creator submissions with Onset.",
  icons: { icon: { url: "/onset.svg?v=2", type: "image/svg+xml" } },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen flex flex-col bg-canvas text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 btn btn-primary"
        >
          Skip to main content
        </a>
        <SiteHeader />
        <AccountGate />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line bg-surface mt-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-ink-muted">
            <div className="flex items-center gap-2.5">
              <Image src="/onset.svg" alt="" width={24} height={24} />
              <span className="[font-family:var(--font-landing)] font-bold text-ink">
                Onset
              </span>
              <span className="text-ink-faint">·</span>
              <span>Built for AWS Amplify Your Ideas (#commercial-potential)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span>AWS Amplify Gen 3</span>
              <span>PostgreSQL 17 + RLS</span>
              <span>Amazon S3</span>
              <span>Amazon Bedrock</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
