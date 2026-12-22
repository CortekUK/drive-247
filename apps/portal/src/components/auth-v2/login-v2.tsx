"use client";

/**
 * The v2 login screen — a split hero with the tenant's brand wash on the left
 * and the sign-in form on the right.
 *
 * Ported from `improv/portal-side`'s `(auth)/login/page.tsx`. It is a COMPONENT
 * here, not a page: `(auth)/login/page.tsx` stays v1 for the other 56 tenants
 * and hands off to this one behind `useV2('login')` — V2_PLAN §3.
 *
 * ── This is the auth path ──────────────────────────────────────────────────
 * Every behaviour of the v1 screen is reproduced below, deliberately and
 * line-for-line: the same `signIn` from the same store, the same rate limiting,
 * the same audit rows, the same policy acceptance, the same reset-password
 * flow, the same role-based redirect. Where the branch had dropped or assumed
 * something, v1 wins. The three places that happened are marked `V1 PARITY`.
 */

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useAuth, useAuthStore } from "@/stores/auth-store";
import { useGoogleSignIn } from "@/hooks/use-google-sign-in";
import { Button } from "@/components/ui-v2/button";
import { GoogleMark } from "@/components/ui/google-mark";
import { Input } from "@/components/ui-v2/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Checkbox } from "@/components/ui-v2/checkbox";
import { Alert, AlertDescription } from "@/components/ui-v2/alert";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Loader2, AlertCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useRateLimiting } from "@/hooks/use-rate-limiting";
import { supabase } from "@/integrations/supabase/client";
import { CompanyMark } from "./company-mark";
import { ForgotPasswordDialogV2 } from "./forgot-password-dialog-v2";
import { SignInCodeDialog } from "./sign-in-code-dialog";
import { HeroTypedHeadline } from "@/components/shared/layout/hero-typed-headline";
import {
  brandInk,
  brandSurface,
  MOBILE_WASH_MASK,
  PHOTO_MASK,
  WASH_MASK,
} from "@/components/auth-v2/brand-surface";
import { useTenantBranding } from "@/hooks/use-tenant-branding";
import { useTenant } from "@/contexts/TenantContext";
import { WRONG_PORTAL_MESSAGE, flagWrongPortal, isWrongPortal, takeWrongPortal } from "@/lib/wrong-portal";
import { useIsAreaHidden } from "@/lib/lean-context";
import { usePortalExperience } from "@/lib/v2-context";
import { usePinnedLightTheme } from "@/hooks/use-pinned-light-theme";

import { PLATFORM_PRIVACY_URL, PLATFORM_TERMS_URL } from "@/lib/legal/urls";

/** The v2 motion (V2_PLAN §12): 200ms ease-out in, opacity only, none for reduced motion. */
const FADE_CLASSES = "transition-opacity duration-200 ease-out motion-reduce:transition-none";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hviqoaokxvlancmftwuo.supabase.co";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2aXFvYW9reHZsYW5jbWZ0d3VvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIzNjM2NTcsImV4cCI6MjA3NzkzOTY1N30.jwpdtizfTxl3MeCNDu-mrLI7GNK4PYWYg5gsIZy0T_Q";

/**
 * The Drive247 wordmark, copied from the landing site's own asset
 * (`apps/web/public/logo-*.png`) so the first screen of the product and the
 * page that sold it carry the identical mark rather than two near-copies.
 *
 * Light/dark here names the GROUND the mark sits on, which is the landing
 * site's convention too — not the app theme, which this page pins to light.
 */
const PLATFORM_LOGO_LIGHT_GROUND = "/drive247-logo-light.png";
const PLATFORM_LOGO_DARK_GROUND = "/drive247-logo-dark.png";

const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().default(false),
  acceptPolicies: z.boolean().default(false),
});

type LoginFormValues = z.infer<typeof loginSchema>;



/**
 * The sign-in fields.
 *
 * The shared `Input` is built for dense dashboard forms: 36px tall, a
 * transparent border and a half-opacity fill. On a page where the controls are
 * the only thing to do, that reads as pale strips floating on the background
 * with no edge. Overridden here rather than in `ui/input.tsx`, which the rest
 * of the portal depends on staying compact.
 *
 * The border does all the defining, because there is no panel behind these to
 * do it — and it has to hold at both ends of the column: over the tint on the
 * left, and over near-white where the wash has faded out on the right. A
 * hairline that reads on the tint disappears against the white, so it is set
 * for the harder of the two. `hover` and the existing focus ring take it
 * further on contact rather than shouting at rest.
 *
 * The `dark:` half is dormant, not dead. `usePinnedLightTheme` holds this page
 * light, so nothing below `dark:` can match while that pin stands — it is kept
 * so lifting the pin restores a readable dark treatment in one move rather
 * than sending a white field onto a deep panel.
 */
const FIELD_CLASS =
  "h-12 rounded-2xl border-slate-900/20 bg-white px-4 text-[15px] shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-colors placeholder:text-slate-400 hover:border-slate-900/30 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:shadow-none dark:placeholder:text-white/40 dark:hover:border-white/30";

/**
 * "Keep me signed in", same problem as the fields one size down: the shared
 * `Checkbox` is a 16px square with a transparent border on a pale fill, which
 * on the tint is a faint smudge rather than something that looks clickable.
 * Given the same white fill and visible border as the inputs it belongs to, and
 * a couple of pixels more to sit against 48px controls. The checked state is
 * untouched — the primitive's own `data-[state=checked]:bg-primary` still
 * fills it with the brand, and `bg-white` cannot displace it because
 * tailwind-merge treats the two as different variants of the same utility.
 *
 * `data-[state=unchecked]:hover:` rather than the branch's
 * `not-data-checked:hover:` — the `not-*` variant is Tailwind v4 syntax and
 * this app is on 3.4, where it would have compiled to nothing at all.
 */
const CHECKBOX_CLASS =
  "size-[18px] rounded-[6px] border-slate-900/25 bg-white transition-colors data-[state=unchecked]:hover:border-slate-900/40 dark:border-white/25 dark:bg-white/[0.06] dark:data-[state=unchecked]:hover:border-white/40";

function LoginV2Content() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signIn, loading, appUser } = useAuth();
  const google = useGoogleSignIn();
  const { branding, hasBrandingData, error: brandingError } = useTenantBranding();
  // Until the tenant's own branding row arrives, `branding` is the placeholder
  // built from TenantContext — which carries no colour columns, so every colour
  // falls back to the hook's DEFAULT_BRANDING (a gold accent). Painting that and
  // then swapping to the real brand is the "two colours on refresh". Hold the
  // brand layers back until the real row (or a failed fetch) is in, then fade
  // them in. The page underneath is the plain light ground, so nothing jumps.
  const brandReady = hasBrandingData || !!brandingError;
  const brandFade = `${FADE_CLASSES} ${brandReady ? "opacity-100" : "opacity-0"}`;
  const { tenant, tenantSlug } = useTenant();
  // A company still on v1, on its v2 link: its own logo, not ours (company-mark.tsx).
  const { v2Link } = usePortalExperience();
  // Read here and CLOSED OVER by getRedirectPath() below, which is a plain
  // function and not a position a hook can be called from.
  const reportsHidden = useIsAreaHidden("reports");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
      acceptPolicies: false,
    },
  });

  const {
    rateLimitStatus,
    checkRateLimit,
    recordLoginAttempt,
    getRateLimitMessage,
    isLocked,
  } = useRateLimiting();

  // Show policy checkbox if tenant has policy versions configured AND hasn't accepted yet
  const requiresPolicyAcceptance = !!(tenant?.privacy_policy_version || tenant?.terms_version) && !tenant?.policies_accepted_at;

  const appName = branding?.app_name || "Drive247";

  // The page is light, so every colour below is resolved for a light ground.
  //
  // This used to read `resolvedTheme`, because at the time nothing pinned the
  // route and painting a pale tint onto a dark document would have been
  // unreadable. `usePinnedLightTheme` is that pin — the document cannot be dark
  // here — so reading the theme would now answer a question the page has
  // already settled, and answer it wrong for anyone whose portal is dark.
  usePinnedLightTheme();
  const isDarkMode = false;

  // ---- Brand colours ----
  //
  // Resolved exactly the way `use-dynamic-theme` resolves them: the
  // mode-specific override first, the base column second. Settings → Appearance
  // writes both, and they are not always the same value — `amgroadside` has a
  // blue `accent_color` and a dark red `light_accent_color`, so reading the
  // base here would paint their login screen a colour the rest of their portal
  // never shows.
  //
  // Both branches are present because, unlike the source branch, this route is
  // not pinned to light.
  const accentSource = isDarkMode
    ? branding?.dark_accent_color ||
      branding?.accent_color ||
      branding?.dark_primary_color ||
      branding?.primary_color
    : branding?.light_accent_color ||
      branding?.accent_color ||
      branding?.light_primary_color ||
      branding?.primary_color;
  const primarySource = isDarkMode
    ? branding?.dark_primary_color || branding?.primary_color
    : branding?.light_primary_color || branding?.primary_color;

  // ---- Hero panel ----
  //
  // One flat colour, taken from the accent and never from a literal. An earlier
  // pass built this as a gradient of `accent_color || secondary_color ||
  // "#6366f1"`, so every tenant who had left their accent unset landed on that
  // one indigo — a purple hero on a green brand. Falling back through to
  // primary keeps the chain brand-derived end to end. See `brandSurface` for
  // why the chart ramp is the wrong source too.
  const hero = brandSurface(accentSource, isDarkMode);
  const heroImage = branding?.hero_background_url || null;

  // A photograph is always a dark ground once scrimmed; the flat panel is only
  // dark in dark mode. Everything drawn on the hero keys off this one value.
  const heroOnDark = !!heroImage || !hero.isLight;

  // Link colour for the form column. See `brandInk` — `text-primary` is
  // invisible on the pale-branded tenants.
  const ink = brandInk(primarySource, isDarkMode);

  // The hero headline, in the accent. Run through `brandInk` for the same
  // reason: the panel behind it is a pale tint of this very colour, so the raw
  // accent would sit roughly 2.5:1 against its own background.
  const accentInk = brandInk(accentSource, heroOnDark);

  // The mobile wash is always the flat tint, never a tenant's hero photograph,
  // so its ground can only go dark with the theme — which is a different
  // question from `heroOnDark` on a tenant who has uploaded a picture.
  const mobileOnDark = !hero.isLight;
  const mobileAccentInk = brandInk(accentSource, mobileOnDark);

  // The mark on this screen is the PLATFORM's, not the operator's (asked for,
  // Sep 24 2026). The tenant's own logo is still what every screen behind the
  // sign-in wears — see `BrandLogo` in the sidebar and top bar — this is the
  // one page that says who built the product rather than who runs the fleet.
  //
  // Two files, one per ground, the same pair the landing page ships: the
  // wordmark's "Drive" is near-black in one and white in the other, so either
  // one on the wrong ground is a rectangle of nothing. `heroOnDark` is true
  // over a tenant's hero photograph, false over the flat tint.
  const heroLogo = heroOnDark ? PLATFORM_LOGO_DARK_GROUND : PLATFORM_LOGO_LIGHT_GROUND;

  // Role-based redirect logic
  const getRedirectPath = (): string => {
    if (appUser?.role === "head_admin" || appUser?.role === "admin" || appUser?.role === "manager") {
      return "/";
    }
    if (appUser?.role === "ops") {
      return "/vehicles";
    }
    if (appUser?.role === "viewer") {
      // A viewer lands on the one read-only screen the product gives them. On a
      // lean tenant that is `/insights`; `/reports` is hidden from the rail
      // there, so landing on it would drop them somewhere they cannot navigate
      // back to. The route itself still answers for everyone — this follows the
      // gate, it does not add a second one.
      return reportsHidden ? "/insights" : "/reports";
    }
    return "/"; // Default fallback
  };

  const from = searchParams.get("from") || getRedirectPath();

  // If already authenticated, redirect to dashboard.
  //
  // `appUser` is required here, not just `user`. The dashboard refuses to render
  // without a profile, so redirecting on a session alone sent the user straight
  // back here — an endless login<->dashboard bounce whenever the profile lookup
  // had failed. Waiting for the profile means the loop cannot form.
  // `appUser.is_active` is part of the guard: the dashboard bounces deactivated
  // users back here, so redirecting them in without checking it produced its own
  // endless loop.
  // A login from another company on this company's address (QA R1.12,
  // lib/wrong-portal.ts): never redirect it in; sign it out here instead.
  const wrongPortal = isWrongPortal(appUser, tenant?.id);
  useEffect(() => {
    // Forgot password is still open: the code signed them in, and they are
    // choosing the password. They go in when that window closes.
    if (forgotOpen) return;
    if (user && appUser && appUser.is_active && !loading && !wrongPortal) {
      router.replace(from);
    }
  }, [user, appUser, loading, router, from, wrongPortal, forgotOpen]);

  useEffect(() => {
    if (takeWrongPortal() || searchParams.get("error") === "wrong_portal") setError(WRONG_PORTAL_MESSAGE);
  }, [searchParams]);

  useEffect(() => {
    if (user && wrongPortal && !loading) {
      setError(WRONG_PORTAL_MESSAGE);
      flagWrongPortal();
      void supabase.auth.signOut({ scope: "local" }).finally(() => router.replace("/login?error=wrong_portal"));
    }
  }, [user, wrongPortal, loading, router]);

  // Signed in and on the way to the dashboard.
  const goingIn = !!user && !!appUser?.is_active && !wrongPortal;

  // Once the form has been on screen it stays there until the dashboard replaces
  // it. Signing in sets `loading`, which used to swap the form for the blank
  // loading screen and back again: the flashing screens reported on iPhone.
  const [formShown, setFormShown] = useState(false);
  useEffect(() => {
    if (!loading && !goingIn) setFormShown(true);
  }, [loading, goingIn]);

  // Show loading screen while checking auth
  if (!formShown && (loading || goingIn)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-muted-foreground">Loading...</span>
        </div>
      </div>
    );
  }

  const onSubmit = async (data: LoginFormValues) => {
    console.log("Sign in button clicked");
    setError("");

    // Check rate limiting
    const rateLimitCheck = await checkRateLimit(data.email);
    if (!rateLimitCheck.allowed) {
      setError(
        getRateLimitMessage() ||
        "Too many failed attempts. Please try again later."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const { error: signInError } = await signIn(
        data.email,
        data.password
      );

      if (signInError) {
        // The credentials were CORRECT — we just couldn't load the profile.
        // Don't record a failed attempt, don't write a login_failed audit row,
        // and don't blame the password.
        // (the enclosing finally clears isSubmitting)
        if ((signInError as { code?: string }).code === "profile_unavailable") {
          setError(signInError.message);
          return;
        }

        // Record failed attempt
        await recordLoginAttempt(data.email, false);

        // Log audit event
        try {
          await supabase.from("audit_logs").insert({
            action: "login_failed",
            details: {
              email: data.email,
              error_type: signInError.message.includes(
                "Invalid login credentials"
              )
                ? "invalid_credentials"
                : "other",
              user_agent: navigator.userAgent,
            },
          });
        } catch (auditError) {
          console.error("Failed to log audit event:", auditError);
        }

        // Security-safe error messages
        if (signInError.message.includes("Invalid login credentials")) {
          setError(
            "Invalid credentials. Please check your email and password and try again."
          );
        } else if (signInError.message.includes("Email not confirmed")) {
          setError("Please confirm your email address before signing in.");
        } else if (signInError.message.includes("Too many requests")) {
          setError("Too many login attempts. Please wait before trying again.");
        } else if (
          signInError.message.includes("deactivated") ||
          signInError.message.includes("inactive")
        ) {
          setError(
            "Your account has been deactivated. Please contact your system administrator."
          );
        } else {
          setError(
            "Unable to sign in. Please check your credentials and try again."
          );
        }

        const updatedRateLimit = await recordLoginAttempt(
          data.email,
          false
        );
        if (
          updatedRateLimit.attemptsRemaining <= 2 &&
          updatedRateLimit.attemptsRemaining > 0
        ) {
          toast({
            title: "Security Notice",
            description: `${updatedRateLimit.attemptsRemaining} attempt${updatedRateLimit.attemptsRemaining > 1 ? "s" : ""} remaining before temporary lockout.`,
            variant: "destructive",
          });
        }
      } else {
        // Record successful attempt
        await recordLoginAttempt(data.email, true);

        // V1 PARITY — the identified login_success row.
        //
        // signIn resolves only after the app_users profile is loaded. Read the
        // freshly committed store value rather than this render's stale
        // `appUser`, otherwise the login audit row has no tenant/actor and
        // cannot be used as real tenant engagement by Health Score. The branch
        // had dropped this read along with `tenant_id`/`actor_id`/`entity_type`
        // from the insert below, which would have written anonymous rows.
        const signedInAppUser = useAuthStore.getState().appUser;

        if (isWrongPortal(signedInAppUser, tenant?.id)) {
          flagWrongPortal();
          // "local": this browser only, so they stay signed in to their own portal.
          await supabase.auth.signOut({ scope: "local" });
          setError(WRONG_PORTAL_MESSAGE);
          router.replace("/login?error=wrong_portal");
          return;
        }

        // Record policy acceptance via edge function (captures IP server-side)
        if (requiresPolicyAcceptance && data.acceptPolicies && tenant?.id) {
          try {
            await fetch(`${SUPABASE_URL}/functions/v1/check-policy-acceptance`, {
              method: "POST",
              headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
              body: JSON.stringify({
                action: "record",
                email: data.email.trim(),
                tenant_id: tenant.id,
                user_agent: navigator.userAgent,
              }),
            });
          } catch (e) {
            console.error("Policy acceptance recording failed:", e);
          }
        }

        // Log successful login
        try {
          await supabase.from("audit_logs").insert({
            action: "login_success",
            tenant_id: signedInAppUser?.tenant_id || tenant?.id || null,
            actor_id: signedInAppUser?.id || null,
            entity_type: "session",
            details: {
              email: data.email,
              remember_me: data.rememberMe,
              user_agent: navigator.userAgent,
            },
          });
        } catch (auditError) {
          console.error("Failed to log audit event:", auditError);
        }

        // Redirect
        router.replace(from);
      }
    } catch (error) {
      console.error("Login error:", error);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot password is a six-digit code in a dialog (forgot-password-dialog-v2),
  // checked by Supabase itself. It used to POST a new password to
  // emergency-password-reset, which checked nothing — anyone who knew a staff
  // address could take the account. Proving control of the mailbox is the
  // whole point of a reset, and the code does exactly that.
  const handleForgotPassword = () => {
    setError("");
    setForgotOpen(true);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background lg:grid lg:grid-cols-2">
      {/* Brand wash.
          Deliberately NOT a background on the hero column: a column paints to
          its own edge, and that edge is a hard vertical line down the middle of
          the screen. This layer spans the whole page and is dissolved by
          `WASH_MASK` instead, so there is no boundary anywhere for the eye to
          land on and the two halves read as one surface. */}
      <div
        aria-hidden
        className={`absolute inset-y-0 left-0 hidden overflow-hidden lg:block ${brandFade} ${
          heroImage ? "w-[58%]" : "w-full"
        }`}
        style={{
          ...(heroImage
            ? {
                backgroundImage: `url(${heroImage})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                maskImage: PHOTO_MASK,
                WebkitMaskImage: PHOTO_MASK,
              }
            : {
                backgroundColor: hero.color,
                maskImage: WASH_MASK,
                WebkitMaskImage: WASH_MASK,
              }),
        }}
      >
        {/* Scrim only over a photograph, which is an unknown and needs one to
            carry white text. The flat colour gets nothing laid over it — a
            scrim, a glow or a gradient would each undo the one thing it is. */}
        {heroImage && (
          <div className="absolute inset-0 bg-gradient-to-tr from-black/75 via-black/55 to-black/35" />
        )}
      </div>

      {/* Brand wash, phones and small tablets.
          The hero column is hidden below `lg`, and it was taking every trace of
          the tenant's colour with it — a green-branded operator and an indigo
          one opened the same near-white page, with the logo the only thing
          telling them apart. This brings the colour down from the top edge and
          fades it out above the fields, so the brand is present without sitting
          behind anything that has to stay readable.

          Always the flat tint, never the photograph: a scrimmed picture behind
          a form on a 390px screen is the legibility problem the desktop layout
          keeps at arm's length by giving it its own column. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 top-0 h-[42vh] lg:hidden ${brandFade}`}
        style={{
          backgroundColor: hero.color,
          maskImage: MOBILE_WASH_MASK,
          WebkitMaskImage: MOBILE_WASH_MASK,
        }}
      />

      {/* The theme toggle stood in this corner until Sep 24 2026. It went with
          the light pin above it: a control that switches a page which is now
          always light had nothing left to do, and the one thing it still did —
          write `localStorage.theme` — changed the operator's portal from a
          screen they had not signed into yet. The toggle in the portal's own
          top bar is where the theme is chosen. */}

      {/* ---------- Left: hero content (lg and up) ----------
          Type colour follows the panel, not the app theme: in light mode the
          panel is a pale tint and white text on it would be unreadable. */}
      <aside
        className={`relative hidden overflow-hidden p-12 lg:flex lg:flex-col lg:justify-between ${brandFade} ${
          heroOnDark ? "text-white" : "text-foreground"
        }`}
      >
        {/* No text fallback beside this any more: it existed for the tenant
            who had uploaded no logo, and the mark is a file that ships with the
            app rather than a URL out of their row, so there is no missing case
            left to catch. */}
        <div className="relative z-10">
          {v2Link ? (
            <CompanyMark />
          ) : (
            <img
              src={heroLogo}
              alt="Drive247"
              className="h-14 w-auto max-w-[220px] object-contain"
            />
          )}
        </div>

        {/* The whole middle band is one line of copy. The Trax chip and the
            greeting that used to sit around it are gone — three competing
            voices in one column, where the big line already says it. */}
        <div className="relative z-10">
          <HeroTypedHeadline
            appName={appName}
            accentInk={accentInk}
            onDark={heroOnDark}
          />
        </div>

        <p
          className={`relative z-10 text-xs ${
            heroOnDark ? "text-white/60" : "text-foreground/50"
          }`}
        >
          © {new Date().getFullYear()} {appName}. All rights reserved.
        </p>
      </aside>

      {/* ---------- Right: sign-in form ---------- */}
      {/* Mobile brand mark, pinned near the top edge rather than riding on the
          form. In the flow it was the first thing in a vertically centred
          column, which put it a third of the way down the screen — floating,
          and low in the brand wash it is supposed to sit in. Lifting it out
          lets the form centre on its own and gives the page the same shape the
          desktop layout has: mark at the top, content in the middle.

          The platform mark, same as the hero column's — `BrandLogo` stood here
          until Sep 24 2026 and drew the tenant's `logo_url` straight out of
          their row. On a phone that was an uncompressed upload (Northwind's is
          1.4 MB) loading over mobile data above the fold, and until it arrived
          the page showed a broken-image glyph where the brand should be. A file
          that ships with the app has no such failure mode.

          `h-8` against the hero's `h-14`: the wordmark is 4.4:1, so the height
          that reads as balanced in a 12-unit-padded column is too wide for a
          390px screen. `w-auto` keeps the ratio and `max-w` catches the
          narrowest phones. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center pt-8 lg:hidden">
        {v2Link ? (
          <CompanyMark small />
        ) : (
          <img
            src={mobileOnDark ? PLATFORM_LOGO_DARK_GROUND : PLATFORM_LOGO_LIGHT_GROUND}
            alt="Drive247"
            className="h-8 w-auto max-w-[180px] object-contain"
          />
        )}
      </div>

      {/* `min-h-screen` so the form centres on a phone too. Below `lg` the
          parent stops being a grid, so this is an ordinary block that shrank to
          its content — `items-center` had nothing to centre within, and the
          form sat against the top edge with the dead space all below it.

          The extra top padding below `lg` reserves the pinned mark's band, so a
          centred form can never ride up into it on a short screen. */}
      {/* Top-anchored on a phone, centred from `lg`.
          Centring in the viewport put the block wherever the middle happened to
          be, which on a tall phone left a large void under the pinned mark that
          grew with the screen. Anchoring to the top makes the distance from the
          mark a spacing decision rather than a by-product of the device height,
          and it stays put across every phone size. Desktop keeps centring —
          there `main` is a grid item filling a full-height row, so the middle
          is exactly where the form belongs. */}
      <main className="relative flex min-h-screen items-start justify-center px-6 pt-[104px] pb-10 sm:px-10 lg:items-center lg:py-12">
        {/* Between the 448px this started at, which read as a thin strip, and
            the 560px that replaced it, which ran too wide once the panel came
            back off. */}
        <div className="w-full max-w-[480px]">
          {/* Below `lg` the hero column is gone and with it the product story,
              leaving a band of empty tint between the pinned mark and the form.
              The same copy runs here at a phone-sized scale, so the two layouts
              say the same thing rather than the small one saying nothing. */}
          <div className="mb-7 lg:hidden">
            <HeroTypedHeadline
              appName={appName}
              accentInk={mobileAccentInk}
              onDark={mobileOnDark}
              compact
            />
          </div>

          {/* No panel — the form sits directly on the wash. The width that
              fixed the "thin strip" problem is on the column above, so it does
              not depend on a card to hold it; the fields carry their own edge
              instead. */}
          <div className="mb-6 space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              Sign in
            </h1>
            <p className="text-sm text-muted-foreground">
              Enter your email and password to access {appName}.
            </p>
          </div>

          {(
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                {getRateLimitMessage() && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{getRateLimitMessage()}</AlertDescription>
                  </Alert>
                )}

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          className={FIELD_CLASS}
                          placeholder="Enter your email"
                          disabled={isSubmitting || goingIn || isLocked}
                          autoComplete="email"
                          autoFocus
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <PasswordInput
                          className={FIELD_CLASS}
                          placeholder="Enter your password"
                          disabled={isSubmitting || goingIn || isLocked}
                          autoComplete="current-password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* feat-001 spec 05.1: the way in without a password. */}
                <Button
                  type="button"
                  variant="link"
                  className="-mt-2 h-auto px-0 py-1 text-sm max-sm:min-h-11"
                  style={{ color: ink }}
                  onClick={() => { setError(""); setCodeOpen(true); }}
                  disabled={isSubmitting || goingIn}
                >
                  Email me a sign-in code
                </Button>
                <SignInCodeDialog
                  open={codeOpen}
                  onOpenChange={setCodeOpen}
                  initialEmail={form.getValues("email") ?? ""}
                />

                <div className="flex items-center justify-between">
                  <FormField
                    control={form.control}
                    name="rememberMe"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                        <FormControl>
                          <Checkbox
                            className={CHECKBOX_CLASS}
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            disabled={isSubmitting || goingIn || isLocked}
                          />
                        </FormControl>
                        <FormLabel className="text-sm font-normal cursor-pointer">
                          Keep me signed in
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    variant="link"
                    className="px-0 text-sm"
                    style={{ color: ink }}
                    onClick={handleForgotPassword}
                    disabled={isSubmitting || goingIn}
                  >
                    Forgot password?
                  </Button>
                  <ForgotPasswordDialogV2
                    open={forgotOpen}
                    onOpenChange={setForgotOpen}
                    initialEmail={form.getValues("email") ?? ""}
                  />
                </div>

                {requiresPolicyAcceptance && (
                  <FormField
                    control={form.control}
                    name="acceptPolicies"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start space-x-2 space-y-0 rounded-md border p-4">
                        <FormControl>
                          <Checkbox
                            className={CHECKBOX_CLASS}
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            disabled={isSubmitting || goingIn || isLocked}
                          />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel className="text-sm font-normal cursor-pointer">
                            I accept the{" "}
                            <a href={PLATFORM_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80" style={{ color: ink }}>
                              Privacy Policy
                            </a>{" "}
                            and{" "}
                            <a href={PLATFORM_TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80" style={{ color: ink }}>
                              Terms &amp; Conditions
                            </a>
                          </FormLabel>
                        </div>
                      </FormItem>
                    )}
                  />
                )}

                <Button
                  type="submit"
                  className="h-12 w-full rounded-2xl text-base"
                  disabled={isSubmitting || goingIn || !form.formState.isValid || (requiresPolicyAcceptance && !form.watch("acceptPolicies"))}
                >
                  {isSubmitting || goingIn ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Sign In"
                  )}
                </Button>

                {/* CONTINUE WITH GOOGLE — same placement and same gate as v1's
                    login. Below the password submit, because that is what the
                    daily user came for. See hooks/use-google-sign-in.ts. */}
                {(google.enabled || google.appleEnabled) && (
                  <>
                    <div className="relative py-1">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">or</span>
                      </div>
                    </div>

                    {google.enabled && (
                    <Button
                      type="button"
                      variant="outline"
                      /* gap-3: the size variant's own gap-1.5 is tight once the
                         mark sits beside text-base on an h-12 row.

                         The outline variant is bg-background on a card that is
                         also near-white, so the button was a hairline border
                         around nothing and read as disabled next to the solid
                         Sign In above it. A 5% primary wash and a 20% primary
                         border give it a surface of its own. Deliberately a
                         tint and not a fill: password is the primary action on
                         this screen and the hierarchy should still say so. */
                      className="h-12 w-full gap-3 rounded-2xl border-primary/20 bg-primary/[0.06] text-base shadow-sm hover:border-primary/30 hover:bg-primary/[0.12] dark:bg-primary/10 dark:hover:bg-primary/20"
                      disabled={google.busy || isSubmitting || goingIn}
                      onClick={() => void google.start("google")}
                    >
                      {google.busy && google.via === "google" ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Connecting to Google...
                        </>
                      ) : (
                        <>
                          {/* size-5, not the button's default 4 — ui-v2 lets an
                              icon's own size- class win, and 16px reads small
                              next to text-base. */}
                          <GoogleMark className="size-5" />
                          Continue with Google
                        </>
                      )}
                    </Button>
                    )}

                    {/* CONTINUE WITH APPLE — Apple's branding: black with the
                        white mark. Shown once Apple is switched on in Supabase. */}
                    {google.appleEnabled && (
                      <Button
                        type="button"
                        data-testid="portal-apple-sign-in"
                        className="h-12 w-full gap-3 rounded-2xl bg-black text-base text-white shadow-sm hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                        disabled={google.busy || isSubmitting || goingIn}
                        onClick={() => void google.start("apple")}
                      >
                        {google.busy && google.via === "apple" ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Connecting to Apple...
                          </>
                        ) : (
                          <>
                            <svg viewBox="0 0 17 20" aria-hidden="true" className="h-5 w-[17px] fill-current">
                              <path d="M14.06 10.62c-.02-2.25 1.84-3.33 1.92-3.38-1.05-1.53-2.68-1.74-3.26-1.76-1.39-.14-2.71.82-3.42.82-.7 0-1.79-.8-2.95-.78-1.52.02-2.92.88-3.7 2.24-1.58 2.74-.4 6.79 1.13 9.01.75 1.09 1.65 2.31 2.82 2.26 1.13-.04 1.56-.73 2.93-.73 1.37 0 1.75.73 2.95.71 1.22-.02 1.99-1.1 2.73-2.2.86-1.26 1.22-2.49 1.24-2.55-.03-.01-2.37-.91-2.39-3.64ZM11.8 3.94c.62-.76 1.05-1.81.93-2.86-.9.04-1.99.6-2.64 1.36-.58.67-1.09 1.75-.95 2.78 1 .08 2.03-.51 2.66-1.28Z" />
                            </svg>
                            Continue with Apple
                          </>
                        )}
                      </Button>
                    )}

                    {google.error && (
                      <p className="text-center text-sm text-destructive">{google.error}</p>
                    )}
                  </>
                )}

                {rateLimitStatus.attemptsRemaining < 5 &&
                  rateLimitStatus.attemptsRemaining > 0 && (
                    <div className="text-center text-sm text-amber-600 dark:text-amber-400">
                      {rateLimitStatus.attemptsRemaining} attempt
                      {rateLimitStatus.attemptsRemaining > 1 ? "s" : ""} remaining
                    </div>
                  )}
              </form>
            </Form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Need help? Contact your system administrator.
          </p>
        </div>
      </main>
    </div>
  );
}

/**
 * `useSearchParams` needs a Suspense boundary of its own. v1's page provides
 * one; this component is rendered from inside v1's `LoginPage` *before* that
 * boundary, so it carries its own — with the identical fallback, so the two
 * paths look the same while they load.
 */
export function LoginV2() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-muted-foreground">Loading...</span>
        </div>
      </div>
    }>
      <LoginV2Content />
    </Suspense>
  );
}

export default LoginV2;
