import { describe, expect, it } from "vitest";
import { customerHref, readCustomerView } from "../../../../apps/portal/src/components/customers-v2/customer-detail/customer-view";

// Every address the customer page has ever had, and where it lands now.
const at = (query: string) => {
  const q = new URLSearchParams(query);
  return readCustomerView(q.get("section"), q.get("tab"));
};
const place = (tab: string, window: string | null = null, fold: string | null = null) => ({ tab, window, fold });

describe("10 the simpler customer page", () => {
  it.each([
    ["", place("details")],
    ["tab=details", place("details")],
    ["tab=rentals", place("rentals")],
    ["tab=money", place("money")],
  ])("10.2 the three tabs: %s", (query, expected) => expect(at(query)).toEqual(expected));

  it.each([
    ["section=identity", place("details")],
    ["section=licence", place("details")],
    ["section=verification", place("details", "verification")],
    ["section=documents", place("details", null, "files")],
    ["section=account", place("details", "status")],
    ["section=consent", place("details", null, "more")],
    ["section=rentals", place("rentals")],
    ["section=money", place("money")],
    ["section=fines", place("money")],
    ["section=reviews", place("rentals")],
    ["section=activity", place("details", "activity")],
  ])("10.14 the eleven old sections still open: %s", (query, expected) => expect(at(query)).toEqual(expected));

  it.each([
    ["tab=payments", place("money")],
    ["tab=gig-driver", place("details", null, "more")],
    ["tab=fines", place("money")],
    ["tab=vehicles", place("rentals")],
    ["tab=documents", place("details", null, "files")],
  ])("10.14 links from other pages still open: %s", (query, expected) => expect(at(query)).toEqual(expected));

  it("10.14 an address nobody knows is the Details tab, not a blank page", () => {
    expect(at("section=nonsense")).toEqual(place("details"));
    expect(at("section=constructor")).toEqual(place("details"));
  });

  it("10.13 a window opens over the tab it was opened from", () => {
    expect(customerHref("c1", "money")).toBe("/customers/c1?tab=money");
    expect(customerHref("c1", "money", "activity")).toBe("/customers/c1?tab=money&section=activity");
    expect(at("tab=money&section=activity")).toEqual(place("money", "activity"));
    expect(at("tab=details&section=more")).toEqual(place("details", null, "more"));
  });
});
