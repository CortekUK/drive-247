"use client";

/**
 * The boxes of the Edit pickup window: where the car is collected, and its lockbox.
 *
 * Handing the keys over is decided per rental (`rentals.delivery_method`). What
 * the car carries is only whether a lockbox was set up for it.
 */

import { useState } from "react";
import Link from "next/link";
import { KeyRound, RefreshCw } from "lucide-react";
import {
  useFmt,
  useHoldSave,
  ActionButton,
  Aside,
  EmptyHint,
  Field,
  List,
  OptionCard,
  Pill,
  Section,
  SwitchRow,
  TextInput,
  textareaCls,
} from "./kit";
import type { PickupLocation } from "@/hooks/use-pickup-locations";
import type { VehicleRecord } from "./use-vehicle-record";

/** Settings → Lockbox accepts 1–20 digits; blank means "any length". */
const CODE_LENGTH_MIN = 1;
const CODE_LENGTH_MAX = 20;
const CODE_LENGTH_DEFAULT = 4;

/**
 * How many digits Generate makes: the length set in Settings → Lockbox.
 *
 * This used to clamp to 3–8, so a fleet set to 10 digits got 8-digit codes
 * from the button next to a page that promised otherwise. Blank, zero or
 * nonsense in Settings means "any length", which takes the default.
 */
export function lockboxCodeDigits(settingLength: number | null | undefined): number {
  const n = Number(settingLength);
  if (!Number.isInteger(n) || n < CODE_LENGTH_MIN) return CODE_LENGTH_DEFAULT;
  return Math.min(n, CODE_LENGTH_MAX);
}

const settingsLink = "font-medium underline underline-offset-2 hover:text-foreground";

export function PickupFields({
  vehicle,
  patch,
  patchNow,
  locations,
  lockboxEnabled,
  lockboxCodeLength,
}: {
  vehicle: VehicleRecord;
  patch: (fields: Partial<VehicleRecord>) => void;
  patchNow: (fields: Partial<VehicleRecord>) => void;
  locations: PickupLocation[];
  /** Tenant-level. With it off, no lockbox message is ever sent. */
  lockboxEnabled: boolean;
  lockboxCodeLength: number;
}) {
  const fmt = useFmt();
  // On = the two fields exist (are not NULL), even while still empty. Off writes
  // NULL. Everything that sends a code treats an empty one as "no code".
  const lockboxOn = vehicle.lockbox_code != null || vehicle.lockbox_instructions != null;

  /** The company sets one code length; a code that isn't that many digits won't open its boxes. */
  const codeDigits = lockboxCodeDigits(lockboxCodeLength);
  /** Blank or 0 in Settings means "any length": then only digits are required. */
  const lengthSet = Number.isInteger(Number(lockboxCodeLength)) && Number(lockboxCodeLength) >= 1;
  const lengthOk = (t: string) => !lengthSet || t.length === codeDigits;
  const [codeDraft, setCodeDraft] = useState<string | null>(null);
  const codeShown = codeDraft ?? vehicle.lockbox_code ?? "";
  const codeIssue =
    codeDraft === null || codeDraft === ""
      ? null
      : !/^\d+$/.test(codeDraft)
        ? "Digits only."
        : codeDraft.length > 20
          ? "Up to 20 digits."
          : !lengthOk(codeDraft)
          ? `Your lockbox codes are ${codeDigits} digits (Settings → Lockbox).`
          : null;

  useHoldSave(codeIssue);

  const generateCode = () => {
    setCodeDraft(null);
    const length = lockboxCodeDigits(lockboxCodeLength);
    const code = Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
    patchNow({ lockbox_code: code });
  };

  return (
    <>
      <Section
        title="Pickup location"
        hint="Your places are set up in Settings → Locations."
      >
        {locations.length === 0 ? (
          <EmptyHint>
            No pickup locations yet. Add them in{" "}
            <Link href="/settings?tab=locations" className={settingsLink}>
              Settings → Locations
            </Link>{" "}
            and they will appear here.
          </EmptyHint>
        ) : (
          <div className="space-y-2.5">
            <OptionCard
              selected={!vehicle.pickup_location_id}
              onClick={() => patchNow({ pickup_location_id: null })}
              title="No fixed place"
              subtitle="Your usual pickup places apply"
            />
            {locations.map((loc) => {
              const selected = vehicle.pickup_location_id === loc.id;
              /* An inactive location is never offered on the booking site, so a
                 car newly pinned to one could not be collected anywhere. It can
                 still be shown — and left — if the car was already there. */
              const blocked = !loc.is_active && !selected;
              return (
                <OptionCard
                  key={loc.id}
                  selected={selected}
                  onClick={() => !blocked && patchNow({ pickup_location_id: loc.id })}
                  disabled={blocked}
                  title={loc.name}
                  subtitle={
                    !loc.is_active
                      ? "Switched off, so a car cannot be put here"
                      : [loc.address, loc.description].filter(Boolean).join(" · ")
                  }
                  right={
                    !loc.is_active ? (
                      <Pill tone="neutral">Inactive</Pill>
                    ) : Number(loc.delivery_fee) > 0 ? (
                      <Pill tone="neutral">{`${fmt.moneyExact(Number(loc.delivery_fee))} fee`}</Pill>
                    ) : (
                      <Pill tone="success">Free</Pill>
                    )
                  }
                />
              );
            })}
          </div>
        )}

        <div className="mt-5 max-w-xs">
          <Field label="Garaged in" hint="The state it is kept and insured in.">
            <TextInput
              value={vehicle.garaging_state}
              onChange={(v) => patch({ garaging_state: v.trim() === "" ? null : v })}
              placeholder="Colorado"
            />
          </Field>
        </div>
      </Section>

      <Section
        tourId="vehicle-lockbox"
        title="Lockbox"
        hint="The customer collects on their own. We send them the code and where to find the box."
        action={
          lockboxOn && lockboxEnabled ? (
            <Pill tone="primary">Set up</Pill>
          ) : lockboxOn ? (
            <Pill tone="warning">Off for the fleet</Pill>
          ) : (
            <Pill tone="neutral">Off</Pill>
          )
        }
      >
        {!lockboxEnabled && (
          <div className="mb-4">
            <Aside tone="warning">
              Lockbox handover is switched off for the whole fleet, so no code is sent to customers.
              Turn it on in{" "}
              <Link href="/settings?tab=lockbox" className={settingsLink}>
                Settings → Lockbox
              </Link>{" "}
              first.
            </Aside>
          </div>
        )}

        <List>
          <SwitchRow
            checked={lockboxOn}
            onChange={(v) => {
              // Off clears the saved code; the typed one must go too, or the box
              // kept showing it after off → on while nothing was saved.
              setCodeDraft(null);
              patchNow(
                v
                  ? { lockbox_code: "", lockbox_instructions: "" }
                  : { lockbox_code: null, lockbox_instructions: null },
              );
            }}
            label="This car has a lockbox"
            hint={lockboxOn ? undefined : "Keys are handed over in person"}
          />
        </List>

        {lockboxOn && (
          <div className="mt-4 space-y-5 rounded-3xl bg-primary-light/50 p-5 ring-1 ring-primary/20">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[10rem_1fr]">
              <Field label="Code">
                <div className="flex gap-2">
                  <TextInput
                    value={codeShown}
                    onChange={(v) => {
                      const t = v.trim();
                      setCodeDraft(t);
                      if (t === "" || (/^\d+$/.test(t) && t.length <= 20 && lengthOk(t))) patch({ lockbox_code: t });
                    }}
                    placeholder={"4471".padEnd(codeDigits, "0").slice(0, codeDigits)}
                  />
                  <ActionButton variant="outline" onClick={generateCode} label="Make a new code">
                    <RefreshCw className="size-4" />
                  </ActionButton>
                </div>
                {codeIssue && (
                  <span role="alert" className="mt-1.5 block text-xs text-destructive">
                    {codeIssue}
                  </span>
                )}
              </Field>
              <Field label="Where to find it" hint="Sent to the customer alongside the code.">
                <textarea
                  value={vehicle.lockbox_instructions ?? ""}
                  onChange={(e) => patch({ lockbox_instructions: e.target.value })}
                  rows={2}
                  placeholder="Rear left wheel arch, magnetic box behind the mudflap."
                  className={textareaCls}
                />
              </Field>
            </div>

            {!vehicle.lockbox_code && (
              <Aside tone="warning">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="size-3.5" />
                  No code yet, so the customer would not be able to open the box.
                </span>
              </Aside>
            )}
          </div>
        )}
      </Section>
    </>
  );
}
