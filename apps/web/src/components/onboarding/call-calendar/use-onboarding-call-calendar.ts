"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getBrowserSupabase } from "@/lib/supabase/browser";

import { isMockSignup } from "../mock-signup";
import { DEFAULT_CALL_CALENDAR, type CallCalendar } from "./onboarding-call-slots";
import { getChosenZone, ZONE_CHANGED_EVENT } from "./onboarding-call-time";

/**
 * The portal's calendar data, read from the signup
 * (apps/portal/src/hooks/use-onboarding-call-calendar.ts): the same two
 * database functions, as the person who has just signed up. The answers have
 * the shape React Query gives in the portal, so the calendar is the same there
 * and here.
 *
 * In the localhost rehearsal nothing is read or booked.
 */

export interface BookCallInput {
  startsAt: Date;
  name: string;
  email: string;
  phone?: string;
  notes?: string;
  timezone: string;
}

export interface BookedCall {
  id: string;
  starts_at: string;
  ends_at: string;
  meeting_url: string | null;
  ics_token: string | null;
  moved: boolean;
}

/** The zone times are shown in: the device's, or the one picked with "change". */
export function useCallZone(): string {
  const [zone, setZone] = useState<string>(() => (typeof window === "undefined" ? "UTC" : getChosenZone()));
  useEffect(() => {
    const update = () => setZone(getChosenZone());
    update();
    window.addEventListener(ZONE_CHANGED_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(ZONE_CHANGED_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return zone;
}

const TRIES = 3;

async function readCalendar(): Promise<CallCalendar> {
  let last: unknown;
  for (let i = 0; i < TRIES; i++) {
    if (i > 0) await new Promise((r) => window.setTimeout(r, 1000 * i));
    const { data, error } = await getBrowserSupabase().rpc("get_onboarding_call_calendar");
    if (!error && data) return data as CallCalendar;
    last = error;
  }
  throw last instanceof Error ? last : new Error("The calendar could not be loaded.");
}

export function useOnboardingCallCalendar({ enabled = true }: { enabled?: boolean } = {}) {
  const fake = isMockSignup();
  const [data, setData] = useState<CallCalendar | undefined>(undefined);
  const [isError, setIsError] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    setIsError(false);
    try {
      const next = fake ? DEFAULT_CALL_CALENDAR : await readCalendar();
      if (alive.current) setData(next);
    } catch {
      if (alive.current) setIsError(true);
    }
  }, [fake]);

  useEffect(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);

  const mutate = async (
    input: BookCallInput,
    on: { onSuccess: (b: BookedCall) => void; onError: (e: unknown) => void },
  ) => {
    setIsPending(true);
    try {
      if (fake) {
        on.onSuccess({
          id: "fake",
          starts_at: input.startsAt.toISOString(),
          ends_at: new Date(input.startsAt.getTime() + (data?.duration_minutes ?? 30) * 60_000).toISOString(),
          meeting_url: null,
          ics_token: null,
          moved: false,
        });
        return;
      }
      const db = getBrowserSupabase();
      const { data: booked, error } = await db.rpc("book_onboarding_call", {
        p_starts_at: input.startsAt.toISOString(),
        p_name: input.name,
        p_email: input.email,
        p_phone: input.phone || null,
        p_notes: input.notes || null,
        p_timezone: input.timezone,
      });
      if (error) throw new Error(error.message);
      // Send the booking's emails now; the 5-minute job would send them anyway.
      void db.functions.invoke("onboarding-call-mailer", { body: { flush: true } }).catch(() => undefined);
      on.onSuccess(booked as BookedCall);
    } catch (e) {
      on.onError(e);
    } finally {
      if (alive.current) setIsPending(false);
    }
  };

  return {
    calendar: { data, isError: isError && !data, isLoading: !data && !isError, refetch },
    book: { mutate, isPending },
    fake,
  };
}
