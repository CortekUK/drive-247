/**
 * Whether the "Book a demo" dialog is open (Neema, 11 Dec 2026).
 *
 * A recording showed a visitor typing into the demo form and the trial signup
 * opening over it ("Checking your setup…", then "Let's get you on the road").
 * The signup reopens itself on page load when this tab last had it open, and on
 * `?signup=start` (the ad link). Someone who asked for a demo is not signing up,
 * so those automatic opens stand aside while the demo is showing. A button the
 * visitor presses still opens the signup as before.
 *
 * `?demo=1` (what /strategy-call redirects to) counts as open from the first
 * moment, before the dialog has had a chance to mount.
 */

let demoOpen = false;

export function setBookDemoOpen(open: boolean): void {
  demoOpen = open;
}

export function isBookDemoOpen(): boolean {
  if (demoOpen) return true;
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).has("demo");
  } catch {
    return false;
  }
}
