/**
 * The stages of a rental, and the one place they are defined.
 *
 * Imported by BOTH the left rail (`shared/layout/app-sidebar-v2.tsx`) and the
 * screen (`rental-detail-v2.tsx`). That is the whole point of the file: the
 * rail and the panel cannot disagree about what stages exist, what they are
 * called, or which one is showing, because neither of them owns the list.
 *
 * A stage is not a nav label. It is a decision the rental carries — who is
 * renting, which car, when and where — so the rail renders each one as its
 * ANSWER where it has one, and as its QUESTION where it does not. `stageValues`
 * below is where those answers are computed, and it is the only file three
 * other stage authors have to touch to light their own line up.
 */

import type { ComponentType } from "react";
import {
  User,
  CalendarDays,
  Package,
  FileSignature,
  ShieldCheck,
  CreditCard,
  KeyRound,
} from "lucide-react";
import { SteeringWheel } from "@/components/ui/steering-wheel";
import type { RentalAnswers } from "./use-rental-answers";
import type { RentalDetailV2 } from "./use-rental-detail-v2";

export type StageId =
  | "customer"
  | "vehicle"
  | "when"
  | "extras"
  | "agreement"
  | "insurance"
  | "payments"
  | "handover";

export type Stage = {
  id: StageId;
  /** Shown on the left of the rail row, and as the panel's title. */
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** What the stage asks while the rental has no answer for it. */
  prompt: string;
};

/**
 * What EVERY stage component is handed. This is the contract four authors
 * build against, so it is small on purpose.
 *
 * It lives here rather than in `rental-detail-v2.tsx` for one boring reason: a
 * stage importing its props type from the screen that renders it is a module
 * cycle, which survives only as long as everybody remembers to write `import
 * type`. Here there is nothing to remember.
 *
 * `detail` is non-null. The screen resolves loading, not-found and
 * no-such-tenant BEFORE it mounts a stage, so no stage has to render a skeleton
 * or guard for a missing rental — the two states a stage handles are "this
 * rental has an answer for me" and "it does not yet".
 */
export type StageProps = {
  /** The rental row with its joined customer and vehicle, plus derived facts. */
  detail: RentalDetailV2;
  /** Move to another stage. The URL is the source of truth; this just sets it. */
  onStage: (stage: StageId) => void;
  /** Re-read the rental after a mutation lands. Returns once the read settles. */
  refetch: () => void;
};

/**
 * In the order an operator actually works a rental: who, then which car, then
 * when and where, then what rides along, then the paperwork, then the day
 * itself. The order is also the accent ramp in `StageItem` — the first decision
 * carries the most tint — so reordering this array changes how the rail reads,
 * not just where things sit.
 */
export const STAGES: readonly Stage[] = [
  { id: "customer", label: "Customer", icon: User, prompt: "Who is renting?" },
  { id: "vehicle", label: "Vehicle", icon: SteeringWheel, prompt: "Which car goes out?" },
  { id: "when", label: "When & where", icon: CalendarDays, prompt: "When and where?" },
  { id: "extras", label: "Extras", icon: Package, prompt: "Anything on top?" },
  { id: "agreement", label: "Agreement", icon: FileSignature, prompt: "Send the contract?" },
  { id: "insurance", label: "Insurance", icon: ShieldCheck, prompt: "Add cover?" },
  { id: "payments", label: "Payments", icon: CreditCard, prompt: "What's owed?" },
  { id: "handover", label: "Handover", icon: KeyRound, prompt: "Where is the car?" },
] as const;

/** The stages this person may open: no Payments for a manager without it. */
export const stagesFor = (canSeePayments: boolean): readonly Stage[] =>
  canSeePayments ? STAGES : STAGES.filter((s) => s.id !== "payments");

/** The stage a rental opens on when the URL says nothing. */
export const DEFAULT_STAGE: StageId = "customer";

const STAGE_IDS = new Set<string>(STAGES.map((s) => s.id));

/**
 * `?stage=…` → a stage, or the default.
 *
 * Never throws and never renders a blank screen for a typo'd or stale link: an
 * unrecognised value resolves to the Customer stage, exactly as an absent one
 * does.
 */
export function readStage(param: string | null | undefined): StageId {
  return param && STAGE_IDS.has(param) ? (param as StageId) : DEFAULT_STAGE;
}

/**
 * Where a stage lives.
 *
 * The stage is in the URL rather than in React state, and that is a decision
 * with three consequences worth keeping: the rail and the page read the same
 * `?stage=` with no shared context between them; a stage is deep-linkable and
 * survives a refresh; and Settings already works exactly this way (`?tab=`), so
 * the two scoped screens behave identically.
 */
export function stageHref(rentalId: string, stage: StageId): string {
  return `/rentals/${rentalId}?stage=${stage}`;
}

/** Payments with the "Take a payment" window already open. */
export function takePaymentHref(rentalId: string): string {
  return `${stageHref(rentalId, "payments")}&take=1`;
}

/**
 * What each stage says in the rail, for THIS rental.
 *
 * `null` means "no answer yet" — the rail then shows the stage's `prompt` on a
 * flat grey ground, which is an honest empty state, not a placeholder. A stage
 * whose data nobody has wired yet MUST return null here rather than a plausible
 * string: on a real rental an invented figure is a lie, and the rail is the one
 * place an operator reads at a glance without checking.
 *
 * Each value carries only what belongs to THIS rental — the customer's name,
 * the car's name, the dates. Never a fact that describes the entity itself (the
 * customer's rating, the car's daily rate): those live in the main panel, and
 * in 280px they crowd out the one thing the rail is for.
 *
 * Adding a stage's line is a one-line edit here, so the four authors of the
 * eight stages never touch the same block.
 */
export function stageValues(detail: RentalDetailV2 | null | undefined): Record<StageId, string | null> {
  return {
    customer: detail?.customerName ?? null,
    vehicle: detail?.vehicleName ?? null,
    when: detail?.dateRangeShort ?? null,

    // Null by decision rather than by omission. The Extras stage IS built and
    // reads real rows — but its answer lives in
    // `rental_extras_selections` and `rental_additional_drivers` — two tables
    // `use-rental-detail-v2` does not join, and must not (V2_PLAN §5: a v2 screen
    // may present differently, it may not read more broadly than v1). This
    // function is pure in `detail`, so there is nothing here to read. The rail
    // asking "Anything on top?" is the honest answer; a guess would not be.
    extras: null,

    // The agreement's real state lives in `rental_agreements`, which this
    // function cannot read — so it is taken from the rental's own denormalised
    // columns, but ONLY when one of them corroborates it.
    //
    // That guard is not caution for its own sake. On the canary tenant 23
    // rentals carry `document_status = 'signed'` or `'completed'` while having
    // no envelope id, no signed document and no row in `rental_agreements` at
    // all. Trusting the column alone would put "Signed" in the rail beside a
    // rental whose agreement was never sent — the exact lie this file's own
    // comment forbids. An envelope id or a signed document is proof a document
    // exists; the status column on its own is not.
    agreement: detail?.rental?.signed_document_id
      ? "Signed"
      : detail?.rental?.docusign_envelope_id
        ? ({ completed: "Signed", signed: "Signed", declined: "Declined", voided: "Voided" }[
            String(detail.rental.document_status ?? "").toLowerCase()
          ] ?? "Awaiting signature")
        : null,

    // `rentals.insurance_status` is the operator's own recorded decision about
    // cover, set on the rental itself rather than asserting that some other row
    // exists — so unlike `document_status` it can be read as it stands. The one
    // value that DOES assert an external object is `bonzah`, so it is paired
    // with the premium that would have been charged for it.
    //
    // `pending` deliberately yields null: it means nobody has decided yet, which
    // is the stage's question ("Add cover?") and not an answer to it.
    insurance: (() => {
      const status = String(detail?.rental?.insurance_status ?? "").toLowerCase();
      if (status === "bonzah") return Number(detail?.rental?.insurance_premium) > 0 ? "Bonzah cover" : null;
      if (status === "uploaded") return "Customer's own";
      if (status === "verified") return "Customer's own, checked";
      if (status === "not_required") return "Not required";
      return null;
    })(),

    // Stays null, and this one is a finding rather than a gap. The number an
    // operator wants here is what is OUTSTANDING, and it exists nowhere on the
    // rental row: it is `sum(ledger_entries.remaining_amount)` less what the
    // applications account for, which needs a query this pure function cannot
    // make. The one column that looks like an answer, `rentals.payment_status`,
    // is not one — on production 69 rentals marked `fulfilled` still owe money
    // and 46 marked `pending` owe nothing, so putting it in the rail would be a
    // lie read at a glance. Lighting this line up is a small addition to
    // `use-rental-detail-v2` (one summed read), not a change here.
    payments: null,

    // How the keys reach the customer, from `rentals.delivery_method` — a
    // handover decision stored on the rental row itself. The handovers, their
    // photographs and their timestamps live in `rental_key_handovers`, which
    // this function cannot read, so nothing here claims the car has actually
    // moved: it says only how it is meant to.
    handover:
      detail?.rental?.delivery_method === "lockbox"
        ? "By lockbox"
        : detail?.rental?.delivery_method === "in_person"
          ? "In person"
          : null,
  };
}

/** One stage's line in the rail: an answer, or grey words when there is nothing yet. */
export type StageLine = { value: string | null; prompt: string; note: NoteLine[] | null; alert: boolean };

/**
 * Every stage's line, answered (feat-044 spec 02). Extras, Agreement, Payments
 * and Handover used to ask a question back ("What's owed?"), which told staff
 * nothing. Now they say what is so; while the answer is still being read the
 * line is blank, never a guess. A draft keeps the questions: nothing is decided.
 */
export function stageLines(
  detail: RentalDetailV2 | null | undefined,
  answers: RentalAnswers | null,
  extras: { value: string | null; note: string | null; loaded: boolean },
): Record<StageId, StageLine> {
  const values = stageValues(detail);
  const notes = stageNotes(detail);
  const draft = !detail || detail.status.value === "draft";
  const lines = {} as Record<StageId, StageLine>;
  for (const s of STAGES) lines[s.id] = { value: values[s.id], prompt: s.prompt, note: notes[s.id] ?? null, alert: false };

  lines.extras.value = extras.value;
  lines.extras.note = extras.note ? [{ text: extras.note }] : null;
  if (draft) return lines;

  lines.extras.prompt = extras.loaded ? "None" : "";
  lines.agreement.prompt = "Not sent";
  lines.insurance.prompt = "Not added";
  const money = answers?.money;
  lines.payments = {
    ...lines.payments,
    value: money && money.state !== "none" ? money.text : null,
    prompt: money ? money.text : "",
    alert: money?.state === "owed",
  };
  const car = answers?.handover;
  lines.handover = {
    value: car?.done ? car.text : null,
    prompt: car?.text ?? "",
    // How the keys reach the customer still matters until they have the car.
    note: car && !car.done && values.handover ? [{ text: values.handover }] : null,
    alert: car?.alert ?? false,
  };
  return lines;
}

/** One line of a rail note — optionally led by a tiny tag ("P", "R"). */
export type NoteLine = { tag?: string; text: string };

/**
 * Quieter lines under a stage's answer in the rail — only where the answer
 * alone leaves out something an operator wants at a glance.
 *
 * When & where: the dates are the answer; WHERE the car goes is the note — one
 * line per end, tagged P and R like the map's pins, each place cut to the part
 * before its first comma. One untagged line when both ends are the same place.
 */
export function stageNotes(detail: RentalDetailV2 | null | undefined): Partial<Record<StageId, NoteLine[] | null>> {
  const r = detail?.rental;
  const short = (a: unknown) => (typeof a === "string" && a.trim() ? a.split(",")[0].trim() : null);
  const from = short(r?.pickup_location || r?.delivery_address);
  const to = short(r?.return_location || r?.collection_address);
  const when: NoteLine[] | null =
    from && to && from === to
      ? [{ text: `At ${from}` }]
      : from || to
        ? [...(from ? [{ tag: "P", text: from }] : []), ...(to ? [{ tag: "R", text: to }] : [])]
        : null;
  return { when };
}
