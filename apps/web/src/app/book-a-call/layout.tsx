import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SITE_URL } from "@/lib/constants";
import { ThemeToggle } from "@/components/shared/theme-toggle";

/*
 * Book a call with Bryan (Leads, Ghulam 21 Dec 2026): the link in the drop-off
 * email and SMS to people who started the signup and did not finish. Bryan's
 * own call calendar, open to people with no portal yet. Not indexed: it is
 * reached from those messages only.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/book-a-call" },
  title: "Book a call — Drive247",
  description: "Book a free call and we'll set up your Drive247 account with you, step by step.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Book a call — Drive247",
    description: "Book a free call and we'll set up your Drive247 account with you, step by step.",
    url: `${SITE_URL}/book-a-call`,
  },
};

export default function BookACallLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      {/* Minimal header — logo only */}
      <header className="border-b border-border/40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <Image
              src="/logo-light.png"
              alt="Drive247"
              width={855}
              height={195}
              className="h-7 w-auto dark:hidden"
              priority
            />
            <Image
              src="/logo-dark.png"
              alt="Drive247"
              width={855}
              height={195}
              className="hidden h-7 w-auto dark:block"
              priority
            />
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {children}
      </main>

      {/* Minimal footer */}
      <footer className="border-t border-border/40 py-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-xs text-muted-foreground sm:px-6">
          <p>&copy; {new Date().getFullYear()} Cortek. All rights reserved.</p>
          <a
            href="mailto:support@drive-247.com"
            className="transition-colors hover:text-foreground"
          >
            support@drive-247.com
          </a>
        </div>
      </footer>
    </div>
  );
}
