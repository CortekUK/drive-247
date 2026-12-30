"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Loader2 } from "lucide-react-nw";

import { useTenant } from "@nw/contexts/TenantContext";
import { useCustomerAuthStore } from "@nw/lib/stores/customer-auth-store";
import { cn } from "@nw/lib/utils";

import { TextField } from "../book/steps/flow-fields";
import { FLOW_COLUMN, PRIMARY_BUTTON, QUIET_LINK } from "../book/steps/step-shell";
import { changeBookingEmail, fetchBookingSteps, nextStep, sendBookingCode, sendBookingRequest, type BookingRequestState } from "./api";
import { CodeEntry } from "./code-entry";
import type { PaidBooking } from "./paid-stash";
import { STEP_NAMES } from "./step-marks";

/** Screen 2 after the money moved: the payment line stays, the email code comes next. A request
 *  (feat-030, spec 06) comes here too: nothing was paid, and the code is what sends it. */
export function CodeScreen({ paid, onEmail, onAgain, onSignedIn }: {
  paid: PaidBooking;
  onEmail: (email: string) => void;
  /** Back to choosing a car, when a request was let go. */
  onAgain: () => void;
  onSignedIn: () => void;
}) {
  const [sending, setSending] = useState<"sending" | "sent" | "failed">("sending");
  const [notice, setNotice] = useState<string | null>(null);
  // An account's email is changed from the account, not from here.
  const signedIn = useCustomerAuthStore((s) => s.membership !== null);
  const [changing, setChanging] = useState(false);
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A request whose code was not typed in 30 minutes is gone, and another code would not bring it back.
  const [gone, setGone] = useState(false);

  const send = async (): Promise<string | null> => {
    if (!paid.token) return paid.request ? "We could not send the code. Please go back and try again." : "We could not send the code. Use the link in your booking email.";
    const result = await sendBookingCode(paid.token);
    if (result.ok) return null;
    if (paid.request && result.code === "not_found") setGone(true);
    return result.message;
  };
  /** The page only says a code was sent once the server says so. */
  const sendFirst = async () => {
    setSending("sending");
    const problem = await send();
    setNotice(problem);
    setSending(problem ? "failed" : "sent");
  };
  // Once when the screen opens. A reload soon after is answered "too soon", and the first code still works.
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void sendFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = async () => {
    if (!paid.token || busy) return;
    setBusy(true);
    setError(null);
    const result = await changeBookingEmail(paid.token, next.trim());
    setBusy(false);
    if (!result.ok) {
      if (paid.request && result.code === "not_found") setGone(true);
      setError(result.message);
      return;
    }
    setChanging(false);
    setNotice(null);
    setSending("sent");
    onEmail(result.email);
  };

  if (gone) {
    return (
      <NotSent
        title={LET_GO}
        message="Your email was not confirmed in time, so your request was not sent. Nothing was charged. Please book again."
        button="Choose a car again"
        onPress={onAgain}
      />
    );
  }
  return (
    <div className={FLOW_COLUMN}>
      <div role="status" className="flex items-center gap-3 rounded-2xl bg-pv-success-light px-4 py-3.5 text-pv-success">
        <CheckCircle2 aria-hidden className="size-5 shrink-0" />
        <p className="text-[14.5px] leading-snug">
          <b className="font-semibold">{paid.request ? "Your car is held for now" : paid.settling ? "Payment is being confirmed by your bank" : "Payment successful"}</b>
          <span className="block text-[13px]">
            {paid.request ? `${paid.vehicleName}, ${paid.amountLabel} to pay at pickup` : `${paid.amountLabel} for ${paid.vehicleName}`}
            {paid.rentalNumber ? ` · ${paid.rentalNumber}` : ""}
          </span>
        </p>
      </div>
      <h1 className="mt-8 text-center text-[26px] font-medium leading-tight tracking-[-0.03em] text-pv-fg sm:text-[32px]">Confirm your email</h1>
      <p className="mt-3 text-pretty text-center text-[15px] leading-relaxed text-pv-muted-fg">
        {sending === "sent" ? "We sent a 6-digit code to" : sending === "sending" ? "Sending a 6-digit code to" : "Your code goes to"}{" "}
        <b className="break-all font-semibold text-pv-fg">{paid.email}</b>. {paid.request ? "Enter it to send your request." : "Enter it to move on. Your booking isn't complete yet."}
      </p>
      {notice ? <p role="alert" className="mt-3 text-center text-[13.5px] text-pv-danger">{notice}</p> : null}
      {changing ? (
        <form
          noValidate
          className="mt-7 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change();
          }}
        >
          <TextField
            id="new-email"
            label="Your correct email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={next}
            onChange={setNext}
            required
            error={error ?? undefined}
          />
          <button type="submit" disabled={busy || next.trim() === ""} className={PRIMARY_BUTTON}>
            {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
            Send the code here
          </button>
          <div className="flex justify-center">
            <button type="button" onClick={() => setChanging(false)} className={cn(QUIET_LINK, "px-2 py-1")}>
              Keep {paid.email}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-6">
          {sending === "failed" ? (
            <button type="button" onClick={() => void sendFirst()} className={PRIMARY_BUTTON}>Send the code again</button>
          ) : (
            <CodeEntry email={paid.email} onResend={send} onSignedIn={onSignedIn} />
          )}
          {signedIn ? null : (
            <p className="mt-2 text-center text-[13px] text-pv-muted-fg">
              Wrong email?{" "}
              <button type="button" onClick={() => setChanging(true)} className={cn(QUIET_LINK, "text-[13px] font-medium text-pv-primary")}>
                Change it
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const LET_GO = "That car was let go";

function NotSent({ title, message, button, onPress }: { title: string; message: string; button: string; onPress: () => void }) {
  return (
    <div className={FLOW_COLUMN}>
      <h1 className="text-center text-[28px] font-medium leading-tight tracking-[-0.03em] text-pv-fg sm:text-[36px]">{title}</h1>
      <p role="alert" className="mt-3 text-pretty text-center text-[15px] text-pv-muted-fg">{message}</p>
      <button type="button" onClick={onPress} className={cn(PRIMARY_BUTTON, "mt-7")}>{button}</button>
    </div>
  );
}

/** Screen 3 of a request: the email is proved, so it goes to the company now (feat-030, spec 06). */
export function RequestScreen({ paid, onGo, onAgain, opening }: { paid: PaidBooking; onGo: () => void; /** Back to choosing a car. */ onAgain: () => void; opening: boolean }) {
  const { tenant } = useTenant();
  const company = tenant?.company_name ?? "The company";
  const [problem, setProblem] = useState<{ message: string; over: boolean } | null>(null);
  const [state, setState] = useState<BookingRequestState | null>(null);
  const send = async () => {
    setProblem(null);
    const result = await sendBookingRequest(paid.rentalId);
    if (result.ok) setState(result.state);
    else setProblem({ message: result.message, over: result.code === "over" });
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (problem) {
    return (
      <NotSent
        title={problem.over ? LET_GO : "Your request was not sent"}
        message={problem.message}
        button={problem.over ? "Choose a car again" : "Try again"}
        onPress={problem.over ? onAgain : () => void send()}
      />
    );
  }
  if (state === null) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status">
        <Loader2 aria-hidden className="size-6 animate-spin text-pv-primary motion-reduce:animate-none" />
        <p className="text-[16px] font-medium text-pv-fg">Sending your request…</p>
      </div>
    );
  }
  const accepted = state === "accepted";
  return (
    <div className={FLOW_COLUMN}>
      <h1 className="text-center text-[28px] font-medium leading-tight tracking-[-0.03em] text-pv-fg sm:text-[36px]">{accepted ? "You're booked" : "Request sent"}</h1>
      <p className="mt-3 text-pretty text-center text-[15px] text-pv-muted-fg">
        {accepted
          ? `${company} accepted your booking of the ${paid.vehicleName}.`
          : `${company} will accept or decline it, within 24 hours at most. We will email you at ${paid.email}.`}
      </p>
      <ol className="mt-8 divide-y divide-pv-fg/[0.07] rounded-3xl border border-pv-fg/[0.08] bg-pv-card px-5">
        <StepRow label="Trip details" state="done" />
        <StepRow label="Email verification" state="done" />
        <StepRow label={accepted ? "Accepted by the company" : "The company answers"} state={accepted ? "done" : "next"} number={3} />
        <StepRow label={`Pay ${paid.amountLabel} at pickup`} state={accepted ? "next" : "later"} number={4} />
      </ol>
      <button type="button" onClick={onGo} disabled={opening} className={cn(PRIMARY_BUTTON, "mt-7")}>
        {opening ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        {accepted ? "See my booking" : "See my request"}
        {opening ? null : <ArrowRight aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

/** Screen 3: what is done, what is left, and the one button that opens their rental. */
export function StepsScreen({ paid, onGo, opening }: { paid: PaidBooking; onGo: () => void; opening: boolean }) {
  const { tenant } = useTenant();
  const status = useQuery({
    queryKey: ["booking-steps", paid.rentalId],
    queryFn: () => fetchBookingSteps(tenant!.id, paid.rentalId),
    enabled: !!tenant?.id,
  });
  const steps = status.data?.ok ? status.data.steps : null;
  // An ID already verified is not a step at all for a returning customer.
  const left = steps?.filter((step) => step.state !== "done") ?? null;
  const next = steps ? nextStep(steps) : null;
  const done = ["Trip details", paid.settling ? "Payment, being confirmed" : "Payment", "Email verification"];

  return (
    <div className={FLOW_COLUMN}>
      <h1 className="text-center text-[28px] font-medium leading-tight tracking-[-0.03em] text-pv-fg sm:text-[36px]">Almost there</h1>
      <p className="mt-3 text-pretty text-center text-[15px] text-pv-muted-fg">
        {left && left.length > 0
          ? `${left.length} ${left.length === 1 ? "step" : "steps"} left before you pick up the ${paid.vehicleName}.`
          : `Your ${paid.vehicleName} is reserved.`}
      </p>
      <ol className="mt-8 divide-y divide-pv-fg/[0.07] rounded-3xl border border-pv-fg/[0.08] bg-pv-card px-5">
        {done.map((label) => <StepRow key={label} label={label} state="done" />)}
        {status.isPending ? <li className="py-4 text-[14px] text-pv-muted-fg">Loading what&apos;s left…</li> : null}
        {left?.map((step, index) => (
          <StepRow key={step.key} label={STEP_NAMES[step.key]} state={step.key === next ? "next" : "later"} number={done.length + index + 1} />
        ))}
      </ol>
      <button type="button" onClick={onGo} disabled={status.isPending || opening} className={cn(PRIMARY_BUTTON, "mt-7")}>
        {opening ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : null}
        {next ? `Continue to ${next === "id" ? "ID verification" : STEP_NAMES[next].toLowerCase()}` : "Open my rental"}
        {opening ? null : <ArrowRight aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

function StepRow({ label, state, number }: { label: string; state: "done" | "next" | "later"; number?: number }) {
  return (
    <li className="flex items-center gap-3.5 py-3.5">
      <span
        aria-hidden
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
          state === "done"
            ? "bg-pv-success text-white"
            : state === "next"
              ? "bg-pv-primary text-pv-primary-fg"
              : "bg-pv-fg/[0.07] text-pv-muted-fg",
        )}
      >
        {state === "done" ? <Check className="size-4" strokeWidth={2.75} /> : number}
      </span>
      <span className={cn("text-[15px] text-pv-fg", state === "next" && "font-semibold", state === "later" && "text-pv-muted-fg")}>{label}</span>
      {state === "done" ? <span className="sr-only">done</span> : null}
    </li>
  );
}
