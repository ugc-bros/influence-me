"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <MotionConfig reducedMotion="user">
          {children}
          <Toaster
            position="bottom-center"
            mobileOffset={{ bottom: "calc(var(--tab-bar, env(safe-area-inset-bottom)) + 14px)" }}
            toastOptions={{
              style: {
                fontFamily: "var(--font-landing)",
                background: "#171c37",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                borderRadius: "999px",
                fontSize: "0.82rem",
                fontWeight: 560,
                boxShadow: "0 18px 36px -12px rgba(15, 22, 54, 0.38)",
              },
            }}
          />
        </MotionConfig>
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
