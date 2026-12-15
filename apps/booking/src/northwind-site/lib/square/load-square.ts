"use client";

/**
 * Square's Web Payments SDK, the parts the booking page uses. The card number
 * goes from Square's own iframe to Square; we only ever see a one-use token.
 * https://developer.squareup.com/reference/sdks/web/payments
 */
export interface SquareToken {
  status: string;
  token?: string;
  errors?: { message?: string }[];
}

export interface SquareCard {
  attach(target: HTMLElement): Promise<void>;
  destroy(): Promise<boolean>;
  tokenize(details?: Record<string, unknown>): Promise<SquareToken>;
}

export interface SquarePayments {
  card(options?: { style?: Record<string, Record<string, string>> }): Promise<SquareCard>;
}

declare global {
  interface Window {
    Square?: { payments(applicationId: string, locationId: string): SquarePayments };
  }
}

/** Square serves a different script for its sandbox. They are not interchangeable. */
const SCRIPT = {
  test: "https://sandbox.web.squarecdn.com/v1/square.js",
  live: "https://web.squarecdn.com/v1/square.js",
} as const;

const loading = new Map<string, Promise<void>>();

/** Loads the script once per page. A failed load is forgotten, so a retry can work. */
export async function loadSquare(setup: { applicationId: string; locationId: string; mode: "test" | "live" }): Promise<SquarePayments> {
  const src = SCRIPT[setup.mode];
  let ready = loading.get(src);
  if (!ready) {
    ready = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loading.delete(src);
        script.remove();
        reject(new Error("Square's script did not load"));
      };
      document.head.appendChild(script);
    });
    loading.set(src, ready);
  }
  await ready;
  if (!window.Square) throw new Error("Square did not start");
  return window.Square.payments(setup.applicationId, setup.locationId);
}
