import { sessionProvesEmail } from "@/lib/server/email-proof";
import { json, serverDb, tenantFromRequest } from "@/lib/server/public-booking";

export const dynamic = "force-dynamic";

/**
 * feat-024 privacy · a renter's login on this company's site.
 *
 *   blocked  may this email sign up or sign in here? yes or no, never the reason
 *   link     connect the signed-in person to their customer record at this company, creating
 *            the record when `create` is set (straight after they proved their email)
 *
 *   email-checked  this session proved the email, so stop asking for a code (feat-024 spec 08)
 *
 * `link` takes the person and their email from their session, never from the body, and only a
 * PROVED email counts (a code from the inbox, Google or Apple). A password sign-up marks an
 * address as confirmed without emailing it, so signing up with someone's address would
 * otherwise open their record.
 * The browser used to write these rows itself, so anyone signed in could link to any customer.
 */

type Db = ReturnType<typeof serverDb>;
const like = (email: string) => email.replace(/[\\%_]/g, (c) => "\\" + c);

async function isBlocked(db: Db, tenantId: string, email: string): Promise<boolean> {
  const [global, identity] = await Promise.all([
    db.from("global_blacklist").select("is_whitelisted").ilike("email", like(email)).limit(1),
    db.from("blocked_identities").select("id").eq("tenant_id", tenantId).eq("is_active", true).ilike("identity_number", like(email)).limit(1),
  ]);
  const g = (global.data ?? [])[0];
  return (!!g && !g.is_whitelisted) || (identity.data ?? []).length > 0;
}

export async function POST(req: Request) {
  const tenant = await tenantFromRequest(req);
  if (!tenant) return json({ error: "unknown site" }, 404);
  const b = (await req.json().catch(() => null)) as Record<string, any> | null;
  const db = serverDb();

  if (b?.action === "blocked") {
    const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
    return json({ blocked: email ? await isBlocked(db, tenant.id, email) : false });
  }

  if (b?.action === "link") {
    const header = req.headers.get("authorization") ?? "";
    const token = /^bearer /i.test(header) ? header.slice(7).trim() : "";
    if (!token) return json({ error: "sign in first" }, 401);
    const { data: auth } = await db.auth.getUser(token);
    const user = auth?.user;
    if (!user?.email || !user.email_confirmed_at) return json({ error: "sign in first" }, 401);
    const email = user.email.toLowerCase();

    const { data: linked } = await db
      .from("customer_users").select("id").eq("auth_user_id", user.id).eq("tenant_id", tenant.id).maybeSingle();
    if (linked) return json({ linked: true });
    if (!sessionProvesEmail(token)) return json({ linked: false });

    const find = async () =>
      (await db.from("customers").select("id").eq("tenant_id", tenant.id).ilike("email", like(email)).limit(1)).data?.[0] ?? null;
    let customer = await find();
    if (!customer && b.create === true) {
      const name = typeof user.user_metadata?.name === "string" ? user.user_metadata.name.trim().slice(0, 200) : "";
      const { data } = await db
        .from("customers")
        .insert({ email, name: name || email.split("@")[0], tenant_id: tenant.id, type: "Individual", status: "Active" } as never)
        .select("id")
        .single();
      customer = (data as { id: string } | null) ?? (await find());
    }
    if (!customer) return json({ linked: false });

    const { error } = await db
      .from("customer_users")
      .insert({ auth_user_id: user.id, customer_id: customer.id, tenant_id: tenant.id } as never);
    // 23505: a second tab linked it first, or the record already has another login.
    if (error) {
      if (error.code !== "23505") return json({ linked: false });
      const { data: now } = await db
        .from("customer_users").select("id").eq("auth_user_id", user.id).eq("tenant_id", tenant.id).maybeSingle();
      return json({ linked: !!now });
    }
    return json({ linked: true });
  }

  if (b?.action === "email-checked") {
    const header = req.headers.get("authorization") ?? "";
    const token = /^bearer /i.test(header) ? header.slice(7).trim() : "";
    const { data: auth } = token ? await db.auth.getUser(token) : { data: null };
    const user = auth?.user;
    if (!user) return json({ error: "sign in first" }, 401);
    if (!sessionProvesEmail(token)) return json({ checked: false });
    const { error } = await db.auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, email_check: false },
    });
    if (error) return json({ checked: false });
    await db
      .from("customer_users")
      .update({ email_verified: true, email_verified_at: new Date().toISOString() } as never)
      .eq("auth_user_id", user.id);
    return json({ checked: true });
  }

  return json({ error: "unknown action" }, 400);
}
