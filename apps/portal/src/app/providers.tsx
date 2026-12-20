"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import NextTopLoader from "nextjs-toploader";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { TenantProvider } from "@/contexts/TenantContext";
import { RealtimeChatProvider } from "@/contexts/RealtimeChatContext";
import { ServiceWorkerRegistrar } from "@/components/push/service-worker-registrar";

function AuthInitializer({ children }: { children: React.ReactNode }) {
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(() => {
    initialize();
  }, [initialize]);

  return <>{children}</>;
}

function GlobalKeyboardShortcuts({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("open-global-search"));
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return <>{children}</>;
}

export function Providers({
  children,
  lightByDefault = false,
}: {
  children: React.ReactNode;
  /** v2: light until the person picks a theme (light-until-chosen.tsx), from the
   *  first paint. Without it a phone in dark mode drew the loading screen dark
   *  and then switched to the light dashboard. */
  lightByDefault?: boolean;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <>
      <NextTopLoader color="hsl(var(--primary))" height={2} showSpinner={false} />
      <QueryClientProvider client={queryClient}>
        <TenantProvider>
          {/* Inside TenantProvider on purpose — it must read the tenant's push
              flag, and registers NOTHING for tenants that have push switched
              off. A service worker intercepts navigations for the whole origin,
              so it is not something to install on operators who get no benefit
              from it. */}
          <ServiceWorkerRegistrar />
          <RealtimeChatProvider>
            <AuthInitializer>
              <ThemeProvider
                attribute="class"
                defaultTheme={lightByDefault ? "light" : "system"}
                enableSystem
                disableTransitionOnChange
              >
                <TooltipProvider>
                  <GlobalKeyboardShortcuts>
                    <Toaster />
                    <Sonner />
                    {children}
                  </GlobalKeyboardShortcuts>
                </TooltipProvider>
              </ThemeProvider>
            </AuthInitializer>
          </RealtimeChatProvider>
        </TenantProvider>
      </QueryClientProvider>
    </>
  );
}
