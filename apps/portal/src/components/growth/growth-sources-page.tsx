"use client";

import { GoogleAdsMark, MetaMark } from "./brand-marks";

/**
 * Growth > Leads > Sources (Part 1 shell).
 *
 * Connecting Meta and Google lead forms is built in Part 2. For now the tab
 * explains what Sources is for, so the board and the tab both exist and read as
 * real. Only leads from a lead FORM arrive here — an ad that sends people to the
 * website does not reach this board.
 */
function SourceCard({ mark, name, blurb }: { mark: React.ReactNode; name: string; blurb: string }) {
  return (
    <div className="rounded-2xl bg-background p-5 ring-1 ring-foreground/[0.07]">
      <div className="flex items-center gap-2.5">
        {mark}
        <h3 className="text-sm font-semibold">{name}</h3>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
      <p className="mt-4 text-[13px] font-medium text-muted-foreground">Connecting is set up in the next step.</p>
    </div>
  );
}

export function GrowthSourcesPage() {
  return (
    <div className="w-full space-y-4">
      <p className="text-sm text-muted-foreground">
        Only leads from a lead form — the form someone fills in inside Facebook, Instagram or Google — arrive on the board. An
        ad that sends people to your website does not.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <SourceCard
          mark={<MetaMark className="size-6" />}
          name="Meta"
          blurb="Facebook and Instagram lead forms. Connect your Page and new enquiries land on the board within seconds."
        />
        <SourceCard
          mark={<GoogleAdsMark className="size-6" />}
          name="Google Ads"
          blurb="Google lead forms. Paste a link and a key into your lead form and new enquiries land on the board."
        />
      </div>
    </div>
  );
}
