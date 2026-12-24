import { Manrope } from "next/font/google";

import { resolveTenant } from "@nw/lib/cms/server";
import { BookingFlowShell } from "@nw/site-v2/book/flow-shell";
import { VisitorNotice } from "@nw/site-v2/visitor-notice";

/**
 * The booking screens (/booking, /booking/<car>): full screen, no site header
 * or footer, a close cross instead, like the Drive247 signup. The documents
 * page after payment stays in (site) with the header and footer.
 */

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export default async function BookingFlowLayout({ children }: { children: React.ReactNode }) {
  const tenant = await resolveTenant();
  return (
    <>
      <VisitorNotice enabled={tenant?.maintenance_banner_enabled} message={tenant?.maintenance_banner_message} />
      <BookingFlowShell fontClass={manrope.variable} brandColor={tenant?.primary_color ?? null} v1Look={tenant?.v1_look}>{children}</BookingFlowShell>
    </>
  );
}
