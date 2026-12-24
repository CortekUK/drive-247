/**
 * feat-001 spec 04: a new owner confirms their email and picks a password when
 * they save their first vehicle or customer, not straight after signup (Neema
 * and Ghulam, 24 Dec 2026).
 *
 * The three places that save one call `confirmAccountFirst` right before they
 * write. It answers at once for everyone with nothing left to confirm. For the
 * rest it opens the window (verify-account-dialog-v2.tsx) and waits: true means
 * go on and save, false means the window was closed, so nothing is saved and
 * the form stays as it was typed.
 *
 * No React and no "@" here, so the spec 04 eval runs it in Vitest.
 */
import { needsSignupVerify } from "./signup-verify";

export type AccountGateFor = "vehicle" | "customer" | "customers";
export interface AccountGateAsk {
  what: AccountGateFor;
  finish: (ok: boolean) => void;
}

let ask: AccountGateAsk | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export function confirmAccountFirst(user: Parameters<typeof needsSignupVerify>[0], what: AccountGateFor): Promise<boolean> {
  // No window on the page to answer: never leave a save waiting for one.
  if (!needsSignupVerify(user) || listeners.size === 0) return Promise.resolve(true);
  ask?.finish(false);
  return new Promise((resolve) => {
    const mine: AccountGateAsk = {
      what,
      finish: (ok) => {
        if (ask !== mine) return;
        ask = null;
        tell();
        resolve(ok);
      },
    };
    ask = mine;
    tell();
  });
}

/** The save waiting for the window, if there is one. */
export const readAccountGate = () => ask;
export const subscribeAccountGate = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
