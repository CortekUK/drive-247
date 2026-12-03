import { Editable, cmsHide } from "@nw/lib/cms/editable";
import { cn } from "@nw/lib/utils";
import { CountUp } from "@nw/site-v2/sections/count-up";
import type { SiteNumber } from "@nw/site-v2/sections/site-numbers";

/**
 * The operator's numbers on a tinted strip, each counting up as it scrolls in
 * (`CountUp`): home's "Why rent" section and the About page's story close
 * with it. Nothing at all when there are no numbers to show.
 *
 * `edit` makes each number and its label editable in place and gives each a
 * Hide handle (home only); `section` is the strip's own Hide handle.
 */
export function NumbersStrip({
  numbers,
  className,
  edit,
}: {
  numbers: SiteNumber[];
  className?: string;
  edit?: { path: string; editing: boolean; hidden: boolean };
}) {
  if (numbers.length === 0) return null;
  const editing = edit?.editing === true;
  return (
    <dl
      data-reveal
      {...(edit ? cmsHide(`${edit.path}.hidden`, edit.hidden, "numbers", "bottom") : {})}
      className={cn(
        "grid rounded-2xl bg-pv-tint px-2 py-2",
        className,
        numbers.length >= 4 ? "grid-cols-2 md:grid-cols-4" : numbers.length === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      {numbers.map((stat, index) => (
        <div
          key={stat.key}
          {...(edit ? cmsHide(`${edit.path}.${stat.key}.hidden`, stat.hidden === true, "number") : {})}
          className={cn(
            "flex flex-col-reverse items-center px-3 py-6 text-center md:py-8",
            // Hairlines between the numbers: down the middle on a phone's
            // two-by-two, between every pair in a single row.
            index % 2 === 1 && "border-l border-pv-primary/15",
            index >= 2 && numbers.length >= 4 && "max-md:border-t max-md:border-pv-primary/15",
            index === 2 && "md:border-l md:border-pv-primary/15",
          )}
        >
          <dt className="mt-2 text-[13px] font-medium text-pv-muted-on-tint md:text-[14px]">
            {edit ? <Editable path={`${edit.path}.${stat.key}.label`}>{stat.label}</Editable> : stat.label}
          </dt>
          <dd className="text-[38px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-pv-fg sm:text-[46px] lg:text-[54px]">
            {editing ? (
              // A static value while editing: a number that counts up under the caret cannot be typed into.
              <Editable path={`${edit!.path}.${stat.key}.value`}>
                {stat.text ?? `${stat.prefix}${stat.to.toFixed(stat.decimals)}${stat.suffix}`}
              </Editable>
            ) : stat.text ? (
              stat.text
            ) : (
              <CountUp to={stat.to} decimals={stat.decimals} prefix={stat.prefix} suffix={stat.suffix} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
