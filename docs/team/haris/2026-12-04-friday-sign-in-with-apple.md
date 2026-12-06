# Sign in with Apple · landing page signup, v2 booking site, v2 portal

For Haris. Written Friday 4 Dec 2026.

## The request

The Apple Developer account now exists, so bring back "Continue with Apple" (dropped on 19 Nov, `088b9d5b2`, for lack of one), on v2: the landing page signup, the v2 booking site's customer sign-in and sign-up, and the v2 portal login.

## Apple setup (developer.apple.com, team 2HYSZ8RAJH, Ghulam's individual account)

| Item | Value |
|---|---|
| App ID | `com.cortek.drive247` (Sign in with Apple, primary). `com.drive247.app` was taken. |
| Services ID (the client ID) | `com.cortek.drive247.signin` |
| Domains | `hviqoaokxvlancmftwuo.supabase.co`, `csjouxrkblpsoihyejel.supabase.co` |
| Return URLs | `https://<both projects>.supabase.co/auth/v1/callback` |
| Key | `BR235MLN83`. The `.p8` file is kept off the repo. |
| Client secret | An ES256 JWT made from the key. **Expires 2 June 2027** (Apple's maximum is 6 months); it must be remade and saved in Supabase before then, or Apple sign-in stops. |

## How it works

- Each button shows only when Supabase's `/auth/v1/settings` says Apple is on (`lib/apple-sign-in.ts` in web, booking and portal). No Vercel switch. Turning Apple off in Supabase hides every button.
- Landing page signup: Apple takes Google's exact path (`?signup=apple`, `signup-begin-oauth` now accepts `apple`). The welcome email says "using Apple".
- Booking site (v2 only): the same join as Google (`customer-google-link`), return marker `?oauth=apple`.
- Portal (v2 login): the same membership check as Google. Someone who hides their email from Apple gets a relay address that matches no staff login, and is told so.

## Checked

| Check | Result |
|---|---|
| Client secret against Apple's token endpoint | Accepted (`invalid_grant` for a fake code, not `invalid_client`) |
| Staging Supabase after switching Apple on | `/auth/v1/settings` apple = true; authorize redirects to Apple with `com.cortek.drive247.signin` |
| Apple's sign-in page | "Use your Apple Account to sign in to Drive247", no configuration error |
| Buttons, locally (Apple faked on) | Shown on all three; portal click goes to Apple with `?oauth=apple` |

## Production (4 Dec, Ghulam: "merge in staging and then in main")

| Step | Result |
|---|---|
| Google on the landing page | Followed only the Vercel switch `NEXT_PUBLIC_SIGNUP_GOOGLE_ENABLED`, set for production and ray2 only, so staging and ray1 showed Apple alone. Now it also follows Supabase's settings, like Apple (`78142971e`). |
| main | Fast-forwarded to `78142971e` (only these two commits were on staging and not on main). |
| Functions | `signup-begin-oauth`, `signup-provision`, `customer-google-link` deployed to production one by one. Each bundle has the new code; each answers its normal validation error. Production matched `main` for all three beforehand. |
| Supabase production | Apple switched on with the same client ID and secret. `/auth/v1/settings`: apple and google true. |
| Portal was pinned | Every production portal address (`*.portal.drive-247.com` and the customer `portal.` domains) still served `dpl_BSc1Wnt9…`, a build of `bf517cef` (28 Nov). New builds succeeded but none went live, so about 120 portal commits since 28 Nov were not on the live portal. Ghulam chose to put today's build live: `dpl_Dmk6SkwQ…` promoted. Undo: Vercel rollback to the 28 Nov build. |
| Live check after | Google and Apple shown and opening their sign-in pages on www.drive-247.com, northwind.drive-247.com and northwind.portal.drive-247.com. Portal login loads with no page errors for northwind, obrental, zovarent, luxuriousc; no portal runtime errors. |

## Still to do

- A real Apple ID and Google sign-in on each of the three.
- Apple → Services → Sign in with Apple for Email Communication: register `drive-247.com` and `support@drive-247.com`.
