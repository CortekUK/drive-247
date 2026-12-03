import { Editable, cmsHide, cmsSection } from "@nw/lib/cms/editable";
import { cn } from "@nw/lib/utils";
import { shows, type HomeContent } from "@nw/site-v2/home-content";
import { AnytimeArt, PaperworkArt, PocketArt, PriceArt } from "@nw/site-v2/illustrations/home-scenes";
import { CARD, SITE_WIDE } from "@nw/site-v2/kit";
import { NumbersStrip } from "@nw/site-v2/sections/numbers-strip";
import { applyNumberOverrides, loadSiteNumbers } from "@nw/site-v2/sections/site-numbers";

/**
 * "Why rent from <operator>" — the four things this booking site really does
 * for the operator's customers, in the operator's voice, each led by its own
 * picture, then the numbers.
 *
 * The points are the product's, true for every operator on it: book online at
 * any hour; the total, fees and all, is on screen before you pay; the licence
 * check and the agreement are done from your phone; and the booking, payments,
 * agreement and messages live in the customer's account.
 *
 * The numbers (`loadSiteNumbers`, shared with the About page) count up as they
 * scroll in (`CountUp`).
 */

/** The pictures, by position: wide and narrow cards alternate by row. */
const ART: { Art: React.ComponentType<{ className?: string }>; wide: boolean }[] = [
  { Art: AnytimeArt, wide: true },
  { Art: PriceArt, wide: false },
  { Art: PaperworkArt, wide: false },
  { Art: PocketArt, wide: true },
];

export async function WhyRentSection({ content }: { content: HomeContent }) {
  const { whyRent, numbers: own, editing } = content;
  const numbers = applyNumberOverrides(await loadSiteNumbers(), own, editing);

  return (
    <>
      {shows(whyRent, editing) ? (
        <section
          aria-labelledby="why-rent-title"
          {...cmsSection("home.why_rent", "Why rent from us")}
          {...cmsHide("home.why_rent.hidden", whyRent.hidden)}
          className={cn(SITE_WIDE, "pt-20 md:pt-28")}
        >
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <h2
              id="why-rent-title"
              className="text-[32px] font-extrabold leading-[1.06] tracking-[-0.045em] text-pv-fg [text-wrap:balance] sm:text-[42px] lg:text-[48px]"
            >
              <Editable path="home.why_rent.title">{whyRent.title}</Editable>
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-pv-muted-fg [text-wrap:balance] md:text-[17px]">
              <Editable path="home.why_rent.subtitle">{whyRent.subtitle}</Editable>
            </p>
          </div>

          {/* Wide and narrow cards alternate, so the two rows lean opposite ways. */}
          <ul data-reveal-group className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-5">
            {whyRent.points.map(({ title, body }, index) => {
              const { Art, wide } = ART[index] ?? ART[0];
              return (
                <li
                  key={index}
                  className={cn(
                    CARD,
                    "group flex flex-col overflow-hidden p-3 transition-colors duration-200 ease-out hover:border-pv-primary/40 motion-reduce:transition-none",
                    wide ? "lg:col-span-7" : "lg:col-span-5",
                  )}
                >
                  <div className="flex h-[160px] items-center justify-center rounded-xl bg-pv-tint/60 px-6 sm:h-[220px]">
                    <Art className="max-w-[220px] transition-transform sm:max-w-[300px] duration-200 ease-out group-hover:scale-[1.03] motion-reduce:transition-none" />
                  </div>
                  <div className="px-3 pb-3 pt-5">
                    <h3 className="text-[19px] font-bold leading-snug tracking-[-0.02em] text-pv-fg [text-wrap:balance] md:text-[21px]">
                      <Editable path={`home.why_rent.points.${index}.title`}>{title}</Editable>
                    </h3>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-pv-muted-fg">
                      <Editable path={`home.why_rent.points.${index}.body`}>{body}</Editable>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* The numbers are their own block, so they can be hidden on their own. */}
      {shows(own, editing) ? (
        <div {...cmsSection("home.home_numbers", "Numbers")} className={cn(SITE_WIDE, shows(whyRent, editing) ? "" : "pt-20 md:pt-28")}>
          <NumbersStrip
            numbers={numbers}
            className="mt-5"
            edit={{ path: "home.home_numbers", editing, hidden: own.hidden }}
          />
        </div>
      ) : null}
    </>
  );
}
