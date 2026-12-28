"use client";

/**
 * Is the "Add a card" window open? Set by AddCardHost. The email code and
 * password window waits for it: opened together, the code window sat behind the
 * card window and took over the keyboard and the taps, so the card could not be
 * typed in (found 22 Dec 2026).
 */
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

export function setAddCardOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

export function useAddCardOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}
