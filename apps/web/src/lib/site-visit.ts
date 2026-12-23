/**
 * The landing page's own visitor counter (Ads tab in the super admin, 23 Dec 2026).
 *
 * One beacon per page load to the site-visit function. It carries a random id kept in this
 * browser (localStorage "d247_vid"), the page path, the referrer, utm_source / utm_medium, and
 * whether the link carried a Google or Meta ad click id, so the Ads tab can count visitors per
 * day and say where they came from. No IP address, no name, no cookie.
 *
 * It is registered through the privacy gate as "analytics" (app/layout.tsx): a UK/EU visitor who
 * has not accepted cookies sends nothing. Like the other tags it runs only on the live site and
 * never inside a frame. Counting is switched on and off from the Ads tab (Landing page → Connect).
 */
import { LIVE_SITE_CHECK } from "@/lib/analytics";

export function siteVisitScript(supabaseUrl: string | undefined): string {
  if (!supabaseUrl) return "";
  const endpoint = JSON.stringify(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/site-visit`);
  return (
    `if(window.self===window.top&&${LIVE_SITE_CHECK}){try{` +
    `var k="d247_vid",v=localStorage.getItem(k);` +
    `if(!v){v=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():(Date.now().toString(36)+Math.random().toString(36).slice(2,12));localStorage.setItem(k,v)}` +
    `var q=new URLSearchParams(location.search),b=JSON.stringify({v:v,p:location.pathname,r:document.referrer,` +
    `s:q.get("utm_source"),m:q.get("utm_medium"),g:(q.has("gclid")||q.has("gbraid")||q.has("wbraid"))?1:0,f:q.has("fbclid")?1:0}),u=${endpoint};` +
    `if(navigator.sendBeacon){navigator.sendBeacon(u,new Blob([b],{type:"text/plain"}))}` +
    `else{fetch(u,{method:"POST",body:b,keepalive:true,headers:{"content-type":"text/plain"}})}` +
    `}catch(e){}}`
  );
}
