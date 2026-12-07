/**
 * The email this device last signed up or signed in with (Neema, 7 Dec 2026):
 * a device that has signed up before opens the signup on "Welcome back" for
 * that email, with one button that emails the 6-digit code. Shown once per
 * tab; "Use a different email" forgets it. Only the address is kept, never a
 * password or a token. Browser only; never throws.
 */

const KEY = "d247_signup_email";
const SHOWN_KEY = "d247_welcome_back_shown";

export function rememberSignupEmail(email: string | null | undefined): void {
  try {
    const v = (email ?? "").trim().toLowerCase();
    if (v && v.length <= 254 && v.includes("@")) window.localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked */
  }
}

export function rememberedSignupEmail(): string | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v && v.length <= 254 && v.includes("@") ? v : null;
  } catch {
    return null;
  }
}

export function forgetSignupEmail(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

/** Once per tab, so closing "Welcome back" is not undone by the next render. */
export function welcomeBackShown(): boolean {
  try {
    return window.sessionStorage.getItem(SHOWN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markWelcomeBackShown(): void {
  try {
    window.sessionStorage.setItem(SHOWN_KEY, "1");
  } catch {
    /* storage blocked */
  }
}
