/**
 * `/signup/finish` exchanges its link for a sign-in while the page's code is still downloading
 * (12 Dec 2026): on a phone that is a few seconds of head start. This script runs the moment the
 * page arrives; `signupFinishLaterRedeem` picks the answer up, and simply asks itself when there is
 * none or it was not a plain yes. The token goes to our own function and nowhere else.
 */

import { DATABASE_REGION } from "@/lib/functions-region";

interface EarlyRedeem {
  token: string;
  answer: Promise<unknown>;
}

declare global {
  interface Window {
    __d247Redeem?: EarlyRedeem;
  }
}

export function earlyRedeemScript(url: string, anonKey: string): string {
  const endpoint = `${url}/functions/v1/signup-finish-later?forceFunctionRegion=${DATABASE_REGION}`;
  // `<` escaped so nothing in here can close the script tag.
  const js = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c");
  return (
    `(function(){try{var q=new URLSearchParams(location.search),t=q.get("t");` +
    `if(q.get("signup")!=="finish"||!/^[A-Za-z0-9_-]{43}$/.test(t||""))return;` +
    `var a=fetch(${js(endpoint)},{method:"POST",headers:{apikey:${js(anonKey)},Authorization:${js(`Bearer ${anonKey}`)},"Content-Type":"application/json"},` +
    `body:JSON.stringify({action:"redeem",token:t})}).then(function(r){return r.ok?r.json():null}).catch(function(){return null});` +
    `window.__d247Redeem={token:t,answer:a}}catch(e){}})()`
  );
}

/** How long to wait on the early answer before asking again in the ordinary way. */
const WAIT_MS = 15_000;

/** The early answer for this token, once. Null when there was none, or it failed. */
export async function takeEarlyRedeem(token: string): Promise<unknown> {
  if (typeof window === "undefined") return null;
  const early = window.__d247Redeem;
  if (!early || early.token !== token) return null;
  delete window.__d247Redeem;
  return Promise.race([early.answer, new Promise((resolve) => setTimeout(() => resolve(null), WAIT_MS))]);
}
