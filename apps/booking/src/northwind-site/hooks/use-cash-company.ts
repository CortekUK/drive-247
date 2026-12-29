"use client";

import { useQuery } from "@tanstack/react-query";

/**
 * Does the company whose site this is take cash for now (feat-030, spec 06)? `undefined`
 * until known. When it cannot be read the answer is no, so a card company is never stopped.
 */
export function useCashCompany(enabled = true): boolean | undefined {
  const { data, isError } = useQuery({
    queryKey: ["nw-cash-company"],
    queryFn: async () => {
      const res = await fetch("/api/booking/cash");
      if (!res.ok) throw new Error(`cash check answered ${res.status}`);
      return ((await res.json()) as { cash?: unknown }).cash === true;
    },
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return data ?? (isError ? false : undefined);
}

/**
 * The badge a customer sees. A request the company accepted stays Pending until pickup, and
 * "Awaiting confirmation" would contradict the email that confirmed it. Only the words change.
 */
export function useShownLifecycle() {
  const cash = useCashCompany() === true;
  return <L extends string>(rental: { lifecycle: L; approvalStatus: string | null }): L | "upcoming" =>
    cash && rental.lifecycle === "pending" && (rental.approvalStatus ?? "").trim().toLowerCase() === "approved" ? "upcoming" : rental.lifecycle;
}
