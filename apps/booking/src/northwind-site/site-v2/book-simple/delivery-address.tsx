"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react-nw";

import { findAddresses, type DeliveryCircle, type FoundAddress } from "@nw/lib/google-places";
import { cn } from "@nw/lib/utils";

import { BAR_FIELD } from "./place-picker";

export interface DeliverySetup {
  /** The chosen address, or "" while none has been picked from the list. */
  address: string;
  onAddress: (address: string, km: number | null) => void;
  circle: DeliveryCircle | null;
  /** "15.5 miles", for the sentence under the box. Null when the company set no area. */
  reach: string | null;
}

/**
 * "Deliver to my address": the customer picks their address from Google's list,
 * which only holds places inside the company's delivery area. Typing alone is
 * never enough, so nobody pays for a delivery the company does not make.
 */
export function DeliveryAddress({ address, onAddress, circle, reach }: DeliverySetup) {
  const [typed, setTyped] = useState(address);
  const [found, setFound] = useState<FoundAddress[] | null>(null);
  const [state, setState] = useState<"idle" | "looking" | "failed">("idle");
  const asked = useRef(0);

  useEffect(() => {
    if (address) setTyped(address);
  }, [address]);

  useEffect(() => {
    const text = typed.trim();
    if (address || text.length < 4) {
      setFound(null);
      setState("idle");
      return;
    }
    const turn = ++asked.current;
    const timer = window.setTimeout(() => {
      setState("looking");
      findAddresses(text, circle)
        .then((list) => {
          if (turn !== asked.current) return;
          setFound(list);
          setState("idle");
        })
        .catch(() => {
          if (turn !== asked.current) return;
          setFound(null);
          setState("failed");
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [typed, address, circle]);

  const none = found !== null && found.length === 0;
  return (
    <div className="pb-3">
      <label className={cn(BAR_FIELD, "cursor-text")}>
        <MapPin aria-hidden className="size-[18px] shrink-0 text-pv-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-medium text-pv-muted-fg">Your address</span>
          <input
            id="delivery-address"
            value={typed}
            onChange={(event) => {
              asked.current += 1;
              setTyped(event.target.value);
              if (address) onAddress("", null);
            }}
            placeholder="Start typing, then pick it from the list"
            autoComplete="off"
            className="block w-full truncate bg-transparent text-[16px] font-semibold text-pv-fg outline-none placeholder:font-normal placeholder:text-pv-muted-fg sm:text-[15px]"
          />
        </span>
      </label>
      {found && found.length > 0 ? (
        <ul aria-label="Addresses" className="mt-2 overflow-hidden rounded-2xl border border-pv-fg/[0.09] bg-pv-card">
          {found.map((a) => (
            <li key={a.id} className="border-b border-pv-fg/[0.06] last:border-0">
              <button
                type="button"
                onClick={() => {
                  asked.current += 1;
                  setFound(null);
                  setTyped(a.full);
                  onAddress(a.full, a.km);
                }}
                className="block w-full cursor-pointer px-4 py-2.5 text-left transition-colors duration-200 hover:bg-pv-primary/[0.06]"
              >
                <span className="block truncate text-[15px] font-medium text-pv-fg">{a.main}</span>
                <span className="block truncate text-[12.5px] text-pv-muted-fg">{a.secondary}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p aria-live="polite" className={cn("mt-1.5 px-1 text-[12.5px] text-pv-muted-fg", (none || state === "failed") && "text-pv-danger")}>
        {state === "failed"
          ? "We couldn't look up addresses. Try again in a moment, or choose another place."
          : none
            ? `We don't deliver there.${reach ? ` We deliver within ${reach}.` : ""} Choose another place to pick the car up.`
            : state === "looking"
              ? "Looking…"
              : address
                ? "We bring the car here and collect it here."
                : reach
                  ? `We deliver within ${reach}.`
                  : ""}
      </p>
    </div>
  );
}
