"use client";

/**
 * The portal could not be read, and that says nothing about the address (feat-046, 02.4).
 * Only ever the first screen: a portal that is already open stays open.
 */
import { useEffect } from "react";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TenantLoadFailed({ onRetry }: { onRetry: () => void }) {
  // Back online: carry on without waiting for a press.
  useEffect(() => {
    window.addEventListener("online", onRetry);
    return () => window.removeEventListener("online", onRetry);
  }, [onRetry]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div role="alert" className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
        <WifiOff aria-hidden className="mx-auto mb-4 h-6 w-6 text-muted-foreground" />
        <h1 className="text-lg font-medium text-foreground">We couldn&rsquo;t load your portal</h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          Check your internet connection, then try again. Your account and your data are safe.
        </p>
        <Button type="button" onClick={onRetry} className="w-full">
          Try again
        </Button>
      </div>
    </div>
  );
}
