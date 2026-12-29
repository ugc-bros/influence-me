import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AccountGate } from "@/components/AccountGate";
import { AppProviders } from "@/components/AppProviders";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  applicationName: "Onset",
  title: "Onset",
  description:
    "Find UGC creators, share campaign briefs and review creator submissions with Onset.",
  icons: { icon: { url: "/onset.svg?v=2", type: "image/svg+xml" } },
};

// Lets fixed bars reach the screen edge and pad themselves with safe-area insets.
export const viewport: Viewport = { viewportFit: "cover" };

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
        <AppProviders>
          <SiteHeader />
          <AccountGate />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </AppProviders>
      </body>
    </html>
  );
}
