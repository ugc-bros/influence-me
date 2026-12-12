import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Influence.me — AI-Verified UGC Marketplace on AWS Amplify Gen 3",
  description:
    "Hire vetted UGC & Canvas creators with transparent tier rates, protected weekly payouts, and automatic Amazon Bedrock brief compliance checks.",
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
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line bg-surface mt-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-ink-muted">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-sm bg-action text-white font-display font-bold text-xs">
                I
              </span>
              <span className="font-display font-bold text-ink">
                Influence.me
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
