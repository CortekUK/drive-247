"use client";

import { useEffect, useState } from "react";
import { currentOfferInBrowser, lastKnownOffer, NO_OFFER, type CurrentOffer } from "@/lib/campaign";

/**
 * feat-002 · The running campaign and the leave offer's code, for client
 * components. Re-asks every minute, so a campaign that ends or is stopped
 * early leaves an open tab within a minute.
 */
export function useCurrentOffer(initial?: CurrentOffer | null): CurrentOffer {
  const [offer, setOffer] = useState<CurrentOffer>(() => initial ?? lastKnownOffer() ?? NO_OFFER);
  useEffect(() => {
    let alive = true;
    const ask = () => currentOfferInBrowser().then((o) => alive && setOffer(o));
    ask();
    const id = window.setInterval(ask, 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return offer;
}
