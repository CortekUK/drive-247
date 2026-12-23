/**
 * Custom Auth Email Hook
 *
 * Supabase Auth "Send Email" hook that intercepts default auth emails
 * (signup confirmation, password reset, magic link, etc.) and sends
 * tenant-branded versions via Resend.
 *
 * Configure in Supabase Dashboard → Authentication → Hooks → Send Email
 * Set the URI to this function's URL.
 *
 * SIGNED CALLS ONLY. `verify_jwt = false` makes this URL public, so every call
 * must carry Supabase Auth's Standard Webhooks signature, checked against
 * SEND_EMAIL_HOOK_SECRET. Without that check anyone could make Drive247 send a
 * branded "reset your password" email with a link of their choosing to any
 * address. A missing secret refuses every call rather than skipping the check.
 *
 * RECOVERY IS SENT. Portal staff reset their password with
 * `supabase.auth.resetPasswordForEmail`, which reaches this hook as `recovery`;
 * skipping it (as this used to, "handled via OTP") left staff with no way back
 * in — the OTP reset only exists on the booking site. Only `signup` is skipped:
 * accounts are created confirmed (signup-begin / admin API, autoconfirm on).
 *
 * CODES OR LINKS. A request whose `redirect_to` carries `otp=1` gets a
 * six-digit code instead of a button (the v2 portal: profile email change,
 * password-change check, v2 login's forgot password). The code is Supabase's
 * own OTP — the app checks it with `auth.verifyOtp`, nothing here verifies
 * anything. Every other caller (v1 portal, booking site) keeps its links.
 * The marker only picks the FORMAT; it never decides where a link goes.
 *
 * EMAIL CHANGE GOES TO BOTH ADDRESSES. With "Secure email change" on, Supabase
 * needs the change confirmed from the current address AND the new one. This
 * used to send one email, to the current address only, so the new address
 * never got anything and no change could finish. Note Supabase's naming:
 * `token` / `token_hash` belong to the NEW address, `token_new` /
 * `token_hash_new` to the CURRENT one.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { readSiteLabel } from "../_shared/v2-link.ts";
import {
  getTenantBranding,
  sendResendEmail,
  type TenantBranding,
} from "../_shared/resend-service.ts";
import { emailLink, escapeHtml, renderDrive247Email, type EmailBrand } from "../_shared/drive247-email.ts";
import { otpForCode } from "../_shared/signup-otp.ts";
import { isEmailPending } from "../_shared/signup-account-rules.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const HOOK_SECRET = (Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "").replace("v1,whsec_", "");

/** Only our own domains may receive the auth tokens a verify link redirects with. */
function isAllowedRedirect(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "https:") return false;
    return (
      hostname === "drive-247.com" ||
      hostname.endsWith(".drive-247.com") ||
      hostname.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

/** Is this the project's site URL itself, with no path of its own? */
function isBareSiteUrl(url: string | undefined, siteUrl: string | undefined): boolean {
  if (!url) return false;
  try {
    const target = new URL(url);
    const site = new URL(siteUrl || "https://drive-247.com");
    return target.origin === site.origin && (target.pathname === "/" || target.pathname === "") && !target.search;
  } catch {
    return false;
  }
}

/**
 * The company slug in a booking site's address (`<slug>.drive-247.com`, `<slug>.ray2.…`,
 * `<slug>.localhost`), or null. It only picks whose name and colours the email carries.
 * A portal address is left alone: staff are found through app_users.
 */
function bookingSiteSlug(url: string | undefined): string | null {
  try {
    const { hostname } = new URL(url ?? "");
    const m = /^([a-z0-9-]+)\.((?:staging|ray\d{1,2})\.)?(?:drive-247\.com|localhost)$/.exec(hostname);
    return m ? readSiteLabel(m[1]).slug : null; // v2-acme.… is acme's own site, on its v2 link
  } catch {
    return null;
  }
}

/**
 * A new owner who signs in, or resets their password, with an emailed code has
 * proved their email with it, so the portal must not ask for a second code
 * (Hamza, 22 Dec). While the email
 * is still to confirm, the code just sent is kept (hashed) as the signup's own
 * confirmation code; the portal then hands it to signup-verify-email, which
 * checks it by the usual rules. If this fails, the portal's window asks for a
 * code as before, so it never stops the email.
 */
async function keepAsConfirmationCode(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  userId: string,
  code: string,
): Promise<void> {
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    const meta = data?.user?.app_metadata;
    if (!isEmailPending(meta)) return;
    const signup = meta.d247_signup && typeof meta.d247_signup === "object" ? meta.d247_signup : {};
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: {
        d247_signup: { ...signup, otp: await otpForCode(code), updatedAt: new Date().toISOString() },
      },
    });
    if (error) console.error("custom-auth-email: sign-in code not kept for confirmation:", error.message);
  } catch (e) {
    console.error("custom-auth-email: sign-in code not kept for confirmation:", e);
  }
}

interface AuthEmailHookPayload {
  user: {
    id: string;
    email: string;
    new_email?: string;
    user_metadata?: {
      tenant_id?: string;
      tenant_slug?: string;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type:
      | "signup"
      | "recovery"
      | "invite"
      | "magiclink"
      | "email_change";
    site_url: string;
    token_new?: string;
    token_hash_new?: string;
  };
}

/**
 * Build the Supabase verification URL that users click in the email.
 * After verification, Supabase redirects to the redirect_to URL with auth tokens.
 */
function buildVerificationUrl(
  tokenHash: string,
  type: string,
  redirectTo: string
): string {
  const params = new URLSearchParams({
    token: tokenHash,
    type,
    redirect_to: redirectTo,
  });
  return `${SUPABASE_URL}/auth/v1/verify?${params.toString()}`;
}

/**
 * Build the correct redirect URL for the tenant's booking app.
 * Uses the tenant slug to construct the proper production domain.
 */
function buildRedirectUrl(
  tenantSlug: string | undefined,
  isStaff: boolean,
  actionType: string,
): string {
  if (isStaff) {
    // Staff live on the portal; a reset lands on its reset-password page.
    const path = actionType === "recovery" ? "/reset-password" : "/";
    return tenantSlug
      ? `https://${tenantSlug}.portal.drive-247.com${path}`
      : `https://admin.drive-247.com/admin/login`;
  }
  if (!tenantSlug) {
    return "https://drive-247.com/auth/callback";
  }
  return `https://${tenantSlug}.drive-247.com/auth/callback`;
}

/**
 * Generate the full branded HTML email for a given action type.
 * Uses tenant branding colors (primaryColor, accentColor), logo, and company name throughout.
 */
/** Was this email asked for as a six-digit code? See the header. */
function wantsCode(redirectTo: string | undefined): boolean {
  if (!redirectTo) return false;
  try {
    return new URL(redirectTo).searchParams.get("otp") === "1";
  } catch {
    return false;
  }
}

/**
 * Who is this email-change message going to? `new` is the address being
 * moved TO, `current` the one being moved FROM. Only email_change uses it.
 */
type ChangeLeg = "new" | "current" | "notice";

/** How long a code lasts. Supabase's email OTP default (mailer_otp_exp = 3600s);
 * the booking site's pages say the same (feat-024 03.6). */
const CODE_LIFETIME_TEXT = "1 hour";

function buildBrandedEmail(
  actionType: string,
  confirmationUrl: string,
  branding: TenantBranding,
  code?: string,
  leg?: ChangeLeg,
  /** A customer proving the email they registered with (feat-024 spec 08): the code is in the title. */
  accountCheck = false,
): { subject: string; html: string } {
  const companyName = escapeHtml(branding.companyName);

  // No company (a super admin): Drive247's own logo and colour.
  const brand: EmailBrand | undefined = branding.slug === "drive247" ? undefined : {
    name: companyName,
    logoUrl: branding.logoUrl ? escapeHtml(branding.logoUrl) : null,
    color: /^#[0-9a-f]{6}$/i.test(branding.accentColor) ? branding.accentColor : "#4f46e5",
    contactEmail: escapeHtml(branding.contactEmail),
  };

  // Email-specific content per action type
  let heading = "";
  let bodyText = "";
  let buttonLabel = "";
  let footerNote = "";

  switch (actionType) {
    case "signup":
      heading = `Welcome to ${companyName}!`;
      bodyText = `Thanks for signing up. Please confirm your email address to activate your account and get started.`;
      buttonLabel = "Confirm email address";
      footerNote = `If you didn't create an account with ${companyName}, you can safely ignore this email.`;
      break;
    case "recovery":
      heading = "Reset your password";
      bodyText = `We received a request to reset your password for your ${companyName} account. Click the button below to set a new password.`;
      buttonLabel = "Reset password";
      footerNote = `If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.`;
      break;
    case "magiclink":
      heading = "Your login link";
      bodyText = `Click the button below to log in to your ${companyName} account.`;
      buttonLabel = "Log in";
      footerNote = `If you didn't request this link, you can safely ignore this email.`;
      break;
    case "email_change":
      heading = "Confirm your email change";
      bodyText = `Please confirm your new email address for your ${companyName} account by clicking the button below.`;
      buttonLabel = "Confirm new email";
      footerNote = `If you didn't request this change, please contact support immediately.`;
      break;
    default:
      heading = "Action required";
      bodyText = `Please click the button below to complete the action for your ${companyName} account.`;
      buttonLabel = "Confirm";
      footerNote = "";
      break;
  }

  if (leg === "notice") {
    // feat-024 03.5: a plain notice to the address being moved FROM. No link, no code.
    code = undefined;
    buttonLabel = "";
    heading = "Your email is being changed";
    bodyText = `Someone asked to change the email address on your ${companyName} account. Once the code sent to the new address is entered, you will sign in with that address instead of this one.`;
    footerNote = `If this wasn't you, contact ${companyName} right away.`;
  }

  if (code) {
    buttonLabel = "";
    switch (actionType) {
      case "recovery":
        heading = "Reset your password";
        bodyText = `Use this code to reset the password for your ${companyName} account.`;
        footerNote = `If you didn't ask to reset your password, you can ignore this email. Your password stays the same.`;
        break;
      case "magiclink":
        heading = "Confirm it's you";
        bodyText = `Use this code to confirm it's you on your ${companyName} account.`;
        footerNote = `If you didn't ask for this code, you can ignore this email. Nothing changes without it.`;
        break;
      case "email_change":
        heading = leg === "current" ? "Confirm your email change" : "Confirm your new email";
        bodyText =
          leg === "current"
            ? `Someone asked to move your ${companyName} account to a new email address. Use this code to confirm it was you.`
            : `Use this code to confirm this as the new email address for your ${companyName} account.`;
        footerNote = `If you didn't ask for this change, don't share this code and contact support right away.`;
        break;
    }
  }

  const subject = leg === "notice"
    ? `The email on your ${branding.companyName} account is being changed`
    : code && accountCheck
    ? `${code} is your one-time account verification code`
    : code
    ? actionType === "recovery"
      ? `${code} is your ${branding.companyName} password reset code`
      : actionType === "email_change"
        ? `${code} is your ${branding.companyName} email change code`
        : `${code} is your ${branding.companyName} verification code`
    : actionType === "signup"
      ? `Confirm your ${branding.companyName} account`
      : actionType === "recovery"
        ? `Reset your ${branding.companyName} password`
        : actionType === "magiclink"
          ? `Your ${branding.companyName} login link`
          : actionType === "email_change"
            ? `Confirm your new email for ${branding.companyName}`
            : `Action required — ${branding.companyName}`;

  // The plain letter every Drive247 email uses, with the company's logo and colour.
  const html = renderDrive247Email(
    {
      preheader: code ? `${escapeHtml(code)} is your code. It expires in ${CODE_LIFETIME_TEXT}.` : bodyText,
      title: heading,
      intro: [bodyText],
      ...(code ? { code: escapeHtml(code), outro: [`This code expires in ${CODE_LIFETIME_TEXT}.`] } : {}),
      ...(!code && leg !== "notice"
        ? {
          cta: { label: buttonLabel, href: escapeHtml(confirmationUrl) },
          outro: [`If the button doesn't work, ${emailLink(escapeHtml(confirmationUrl), "open this link", !!brand)} instead.`],
        }
        : {}),
      ...(footerNote ? { note: footerNote } : {}),
    },
    brand,
  );

  return { subject, html };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!HOOK_SECRET) {
    console.error("custom-auth-email: SEND_EMAIL_HOOK_SECRET is not set; refusing");
    return new Response(JSON.stringify({ error: "Hook not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let payload: AuthEmailHookPayload;
  try {
    const raw = await req.text();
    payload = new Webhook(HOOK_SECRET).verify(
      raw,
      Object.fromEntries(req.headers),
    ) as AuthEmailHookPayload;
  } catch {
    console.warn("custom-auth-email: rejected a call with a missing or invalid signature");
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { user, email_data } = payload;

    console.log(
      "Custom auth email hook triggered:",
      email_data.email_action_type,
      "for",
      user.email
    );

    /*
     * Signup confirmation is skipped; RECOVERY is not, and that distinction is
     * the whole of this block.
     *
     * Signup genuinely is handled elsewhere: `signup-begin` issues its own code
     * and `signup-verify-otp` checks it, so a second confirmation email from
     * here would be a duplicate.
     *
     * Recovery was skipped on the same reasoning — "handled via OTP flow
     * (send-verification-otp / verify-otp / reset-password-with-otp)" — but
     * nothing ever called that flow. Grepping apps/portal and apps/admin for
     * those three functions finds one COMMENT and no code. So both login
     * screens called `supabase.auth.resetPasswordForEmail`, Supabase asked this
     * hook to send the recovery mail, and this branch threw it away. The
     * request succeeded, the UI said "Check your email", and nothing was ever
     * sent — for every operator, on every tenant, since the hook shipped.
     *
     * It is also the safer of the two routes, not merely the quicker. Supabase
     * mints a single-use recovery token it verifies itself, which is what
     * proves control of the mailbox. `reset-password-with-otp` does not verify
     * anything: it takes { email, new_password }, finds the auth user and sets
     * the password, with no check of the code it is named after. Wiring the
     * portal to that would have re-created the hole the login screen's own
     * comment describes.
     */
    if (email_data.email_action_type === "signup") {
      console.log(
        `Skipping signup email for ${user.email} — handled by signup-begin's own OTP`
      );
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // A code is typed on the booking site that asked for it, so that site's company comes
    // first. A renter's login can belong to several companies, and at sign-up to none yet.
    let tenantId: string | undefined;
    const siteSlug = wantsCode(email_data.redirect_to) ? bookingSiteSlug(email_data.redirect_to) : null;
    if (siteSlug) {
      const { data: site } = await supabaseAdmin.from("tenants").select("id").eq("slug", siteSlug).maybeSingle();
      tenantId = site?.id;
    }

    // Otherwise the tenant in the user's metadata
    tenantId ??= user.user_metadata?.tenant_id as string | undefined;
    const tenantSlug = user.user_metadata?.tenant_slug as string | undefined;

    // Fallback: look up tenant from customer_users
    if (!tenantId && user.id) {
      const { data: customerUser } = await supabaseAdmin
        .from("customer_users")
        .select("tenant_id")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (customerUser?.tenant_id) {
        tenantId = customerUser.tenant_id;
      }
    }

    // Portal staff and super admins live in app_users. Checked even when the
    // tenant is already known: it decides where the link sends them.
    let isStaff = false;
    if (user.id) {
      const { data: appUser } = await supabaseAdmin
        .from("app_users")
        .select("tenant_id")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (appUser) {
        isStaff = true;
        if (!tenantId && appUser.tenant_id) tenantId = appUser.tenant_id;
      }
    }

    // Fetch full tenant branding (colors, logo, company name, etc.)
    const branding = tenantId
      ? await getTenantBranding(tenantId, supabaseAdmin)
      : {
          companyName: "Drive247",
          logoUrl: null,
          primaryColor: "#1a1a1a",
          accentColor: "#C5A572",
          contactEmail: "support@drive-247.com",
          contactPhone: null,
          slug: "drive247",
        };

    // Use the client-provided redirect URL if it's a valid production URL,
    // otherwise build one from the tenant slug (covers localhost/missing cases)
    //
    // A recovery link that comes back as the bare site URL was SWAPPED, not
    // asked for: Supabase replaces a redirect_to missing from the auth allow
    // list with the site URL (drive-247.com, the sales page). That is how the
    // custom-domain tenants' reset links landed staff on the sales page (Oct 21
    // 2026, Posh2Lux at portal.posh2luxcars.com). Their domains are on the list
    // now; a domain added later and not listed falls back to the tenant's
    // *.portal.drive-247.com address, which always is.
    const clientRedirect = email_data.redirect_to;
    const swappedForSiteUrl =
      email_data.email_action_type === "recovery" && isBareSiteUrl(clientRedirect, email_data.site_url);
    const redirectTo = isAllowedRedirect(clientRedirect) && !swappedForSiteUrl
      ? clientRedirect
      : buildRedirectUrl(
          tenantSlug || (tenantId ? branding.slug : undefined),
          isStaff,
          email_data.email_action_type,
        );

    const actionType = email_data.email_action_type;
    /*
     * Code or link. The `otp=1` marker is not enough on its own: Supabase
     * replaces a redirect_to that is not on the project's allow list with the
     * site URL, so from localhost the marker never arrives. So portal STAFF
     * always get codes for the two actions only the v2 profile triggers for
     * them — email change and the password-change check (magiclink). Recovery
     * stays marker-only: v1's login still sends staff a reset LINK, and a code
     * there would leave them nowhere to type it. Customers keep their links.
     */
    const asCode =
      wantsCode(clientRedirect) ||
      (isStaff && (actionType === "email_change" || actionType === "magiclink"));

    /*
     * One message per recipient. Everything but email_change is one message to
     * the account's address. email_change is one to the NEW address and — when
     * Supabase issued a second token, i.e. Secure email change is on — one to
     * the CURRENT address. See the header for which token belongs to which.
     */
    const messages: { to: string; token: string; tokenHash: string; leg?: ChangeLeg }[] = [];
    if (actionType === "email_change") {
      const newAddress = user.new_email;
      if (newAddress && email_data.token_hash) {
        messages.push({ to: newAddress, token: email_data.token, tokenHash: email_data.token_hash, leg: "new" });
      }
      if (email_data.token_hash_new) {
        messages.push({ to: user.email, token: email_data.token_new ?? "", tokenHash: email_data.token_hash_new, leg: "current" });
      }
      if (!email_data.token_hash_new && user.email && newAddress && user.email !== newAddress) {
        // Secure email change is off, so the old address gets no code: tell it anyway (03.5).
        messages.push({ to: user.email, token: "", tokenHash: "", leg: "notice" });
      }
      if (!messages.length) {
        // No new address in the payload: keep the old behaviour rather than send nothing.
        messages.push({ to: user.email, token: email_data.token, tokenHash: email_data.token_hash });
      }
    } else {
      messages.push({ to: user.email, token: email_data.token, tokenHash: email_data.token_hash });
    }

    for (const message of messages) {
      const confirmationUrl = buildVerificationUrl(message.tokenHash, actionType, redirectTo);
      const { subject, html } = buildBrandedEmail(
        actionType,
        confirmationUrl,
        branding,
        asCode && message.token ? message.token : undefined,
        message.leg,
        actionType === "magiclink" && (user.app_metadata as { email_check?: unknown } | undefined)?.email_check === true,
      );

      // Send via Resend with tenant-specific sender
      const result = await sendResendEmail(
        { to: message.to, subject, html, tenantId },
        supabaseAdmin
      );

      if (!result.success) {
        console.error("Failed to send custom auth email:", result.error);
        return new Response(
          JSON.stringify({ error: result.error || "Failed to send email" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }

      console.log(
        "Custom auth email sent successfully:",
        result.messageId,
        "action:",
        actionType,
        asCode ? "(code)" : "(link)",
        message.leg ?? ""
      );
    }

    if (isStaff && (actionType === "magiclink" || actionType === "recovery") && asCode && email_data.token) {
      // After the answer: Supabase is still saving this same account while it waits for us.
      const keep = keepAsConfirmationCode(supabaseAdmin, user.id, email_data.token);
      // deno-lint-ignore no-explicit-any
      const runtime = (globalThis as any).EdgeRuntime;
      if (runtime?.waitUntil) runtime.waitUntil(keep);
      else await keep;
    }

    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Custom auth email hook error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
