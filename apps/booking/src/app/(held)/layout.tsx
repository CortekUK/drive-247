/**
 * feat-021 · The root layout for the "Opening soon" page only.
 *
 * src/middleware.ts rewrites every page of a held booking site here (a company
 * that skipped the card at signup and has not added one yet). Deliberately
 * bare: no providers, no tenant context, no booking flow.
 */
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Opening soon",
  robots: { index: false, follow: false },
};

export default function HeldLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
