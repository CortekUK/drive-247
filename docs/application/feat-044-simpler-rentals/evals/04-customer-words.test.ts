import { describe, expect, it } from "vitest";
import { cancelWords, chargeWords } from "../../../../apps/booking/src/northwind-site/portal-v2/rentals/charge-words";

describe("04 the words a customer reads on their rental", () => {
  it.each([
    ["Fine", "FINE-431ac54e-0f1b-43cc-b96b-c6264cdd2ed1", "km", "Fine"],
    ["Excess Mileage", "26 excess miles (daily tier, 200 allowance) × 0.35/mile", "km", "Extra mileage · 26 km over"],
    ["Excess Mileage", "Excess mileage — 1,620 miles over the weekly allowance.", "mi", "Extra mileage · 1,620 mi over"],
    ["Excess Mileage", null, "km", "Extra mileage"],
    ["Extension Service Fee", "Extension #1: 2026-11-24 to 2026-12-01", "km", "Extra days · Nov 24 to Dec 1 · service fee"],
    ["Extension Service Fee", "Auto-extend #1: Service Fee", "km", "Extra days · service fee"],
    ["Extension Rental", "Extra days · Sep 24 to Oct 1", "km", "Extra days · Sep 24 to Oct 1"],
    ["Extension Tax", "Extra days · Sep 24 to Oct 1", "km", "Extra days · Sep 24 to Oct 1 · tax"],
    ["Other", "Cleaning · Sand on the seats", "km", "Cleaning · Sand on the seats"],
    ["Other", null, null, "Other"],
    [null, " ", null, "Charge"],
  ])("04.1 %s, saved as %s in %s, reads %s", (category, reference, unit, words) => {
    expect(chargeWords(category, reference, unit)).toBe(words);
  });

  it.each([
    ["rejected_by_admin", null],
    ["customer_requested", null],
    ["", null],
    [null, null],
    ["Trip called off", "Trip called off"],
    ["The payment link was not paid in time", "The payment link was not paid in time"],
  ])("04.2 a cancel reason saved as %s reads %s", (saved, words) => {
    expect(cancelWords(saved)).toBe(words);
  });
});
