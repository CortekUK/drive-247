import * as React from "react"

import { cn } from "@/lib/utils"
import { DateInput } from "@/components/ui/date-input"

/**
 * An iPhone draws a time box at its own width and ignores ours, so it ran over the edge of a
 * form (Hamza, 26 Dec 2026). Without its native look it keeps to ours. A date box is DateInput.
 */
const PHONE_TIME =
  "max-sm:block max-sm:appearance-none [&::-webkit-date-and-time-value]:text-left"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const classes = cn(
        "h-9 w-full min-w-0 rounded-3xl border border-transparent bg-input/50 px-3 py-1 text-base transition-[color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-destructive/20 md:text-sm dark:aria-[invalid=true]:border-destructive/50 dark:aria-[invalid=true]:ring-destructive/40",
        (type === "time" || type === "datetime-local") && PHONE_TIME,
        className
  )
  if (type === "date") return <DateInput data-slot="input" className={classes} {...(props as React.ComponentPropsWithoutRef<"input">)} />
  return <input type={type} data-slot="input" className={classes} {...props} />
}

export { Input }
