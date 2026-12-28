import { describe, expect, it } from "vitest";
import { askAgain, isConnectionProblem, isNoSuchCompany } from "../../../../apps/portal/src/lib/company-load";

const offline = { data: null, error: { code: "", message: "TypeError: Failed to fetch" } };
const found = { data: { id: "1" }, error: null };
const noWait = async () => {};
/** Gives these answers in turn, and counts how often it was asked. */
const answers = (...list: any[]) => {
  const ask = async () => list[Math.min(ask.count++, list.length - 1)];
  ask.count = 0;
  return ask;
};

describe("02 the portal loses its connection", () => {
  it("02.1 only 'no such row' means the address is wrong", () => {
    expect(isNoSuchCompany({ code: "PGRST116" })).toBe(true);
    for (const code of ["", undefined, "42501", "PGRST301", "57014", "PGRST002"]) expect(isNoSuchCompany({ code })).toBe(false);
    expect(isNoSuchCompany(null)).toBe(false);
  });

  it("02.2 no answer or a busy database is a connection problem; a refusal is not", () => {
    for (const code of ["", undefined, null, "PGRST002", "57014"]) expect(isConnectionProblem({ code })).toBe(true);
    for (const code of ["42501", "42703", "PGRST116", "PGRST301"]) expect(isConnectionProblem({ code })).toBe(false);
    expect(isConnectionProblem(null)).toBe(false);
  });

  it("02.2 a short drop is asked again and nobody notices", async () => {
    const ask = answers(offline, found);
    expect(await askAgain(ask, noWait)).toBe(found);
    expect(ask.count).toBe(2);
  });

  it("02.2 it gives up after three tries, and never repeats a real answer", async () => {
    const dead = answers(offline);
    expect(await askAgain(dead, noWait)).toBe(offline);
    expect(dead.count).toBe(3);
    for (const answer of [found, { data: null, error: { code: "PGRST116" } }, { data: null, error: { code: "42501" } }]) {
      const ask = answers(answer);
      expect(await askAgain(ask, noWait)).toBe(answer);
      expect(ask.count).toBe(1);
    }
  });
});
