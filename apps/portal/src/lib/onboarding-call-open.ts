import { useSyncExternalStore } from "react";

/**
 * Is Bryan's booking calendar open right now? The quick tour waits while it is,
 * so the tour never opens on top of the calendar (an owner arriving from the
 * welcome email's `?book-call=1` link gets the calendar first).
 */
let open = false;
const listeners = new Set<() => void>();

export function isOnboardingCallOpen(): boolean {
  return open;
}

export function setOnboardingCallOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOnboardingCallOpen(): boolean {
  return useSyncExternalStore(subscribe, isOnboardingCallOpen, () => false);
}
