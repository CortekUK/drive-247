/**
 * Which screen a staff notification opens.
 *
 * Every rental notice is stored with the plain link `/rentals/<id>`, and a
 * rental with no step in its address opens on Customer. So a refund, a fine and
 * a signature all landed on the same screen. The notice's type says which step
 * it is about, so the step is added here.
 *
 * One place for this: the phone push (push-operator-notification) and the
 * portal's bell both call it. No imports, so both can load it. The step names
 * are the rental page's own (rentals-v2/rental-detail/stages.ts).
 */
const STEP_BY_TYPE: Record<string, string> = {
  fine_new: "payments",
  refund_processed: "payments",
  // The money is what is left to settle on a cancelled rental.
  booking_cancelled: "payments",
  signing_completed: "agreement",
  extension_requested: "when",
  rental_extended: "when",
  booking_renewed: "when",
  rental_started: "handover",
  rental_completed: "handover",
};

/** Families of types, so a new `payment_…` notice is not missed. */
const STEP_BY_PREFIX: ReadonlyArray<readonly [string, string]> = [
  ["payment_", "payments"],
  ["split_payment_", "payments"],
  ["deposit_", "payments"],
  ["bonzah_", "insurance"],
  ["inshur_", "insurance"],
];

/** One rental's page and nothing after it. `/rentals/new` is not a rental. */
const PLAIN_RENTAL = /^\/rentals\/[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export function notificationTarget(type: string | null | undefined, link: string): string;
export function notificationTarget(type: string | null | undefined, link: string | null | undefined): string | null;
export function notificationTarget(type: string | null | undefined, link: string | null | undefined): string | null {
  if (!link) return null;
  // A link that already says where to go is left as it is.
  if (!type || !PLAIN_RENTAL.test(link)) return link;
  const step = Object.hasOwn(STEP_BY_TYPE, type)
    ? STEP_BY_TYPE[type]
    : STEP_BY_PREFIX.find(([prefix]) => type.startsWith(prefix))?.[1];
  return step ? `${link}?stage=${step}` : link;
}
