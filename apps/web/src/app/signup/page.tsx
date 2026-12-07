import { redirect } from "next/navigation";

/**
 * `/signup` and `/signup?r=<token>` (Neema, 6 Dec 2026). The signup lives on
 * the home page, so this only forwards: with a resume token to `/?r=<token>`,
 * which picks the signup up where it was left, and otherwise to
 * `/?signup=start`. Other parameters (UTMs, fbclid) ride along.
 */
export default async function SignupRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  if (!/^[a-f0-9]{64}$/.test(query.get("r") ?? "")) {
    query.delete("r");
    query.set("signup", "start");
  }
  redirect(`/?${query.toString()}`);
}
