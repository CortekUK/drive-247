"use client";

/**
 * The portal's window, button and fields (apps/portal/src/components/ui-v2),
 * for Bryan's calendar only. The landing site's own ones look different, and
 * the calendar has to look the same in both places.
 */
import * as React from "react";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive, Label as LabelPrimitive, Slot } from "radix-ui";

import { cn } from "@/lib/utils";
import { MOTION_CONTENT, MOTION_OVERLAY } from "@/components/ui/motion";

/** The portal's face, greys and corners, set once on the window for everything inside it. */
const PORTAL_LOOK =
  "font-[family-name:var(--font-signup-display),var(--font-sans)] " +
  "[--radius:0.625rem] [--background:hsl(0_0%_100%)] [--foreground:hsl(0_0%_3.9%)] [--muted:hsl(0_0%_96%)] [--muted-foreground:hsl(0_0%_45%)] [--secondary:hsl(240_4%_96%)] [--border:hsl(0_0%_90%)] [--input:hsl(0_0%_90%)] [--ring:hsl(0_0%_63%)] [--destructive:hsl(357_100%_45%)] [--call-hover:hsl(248_68%_95%)] [--call-window:hsl(0_0%_100%)] " +
  "dark:[--background:hsl(0_0%_10%)] dark:[--foreground:hsl(0_0%_84%)] dark:[--muted:hsl(0_0%_18%)] dark:[--muted-foreground:hsl(0_0%_60%)] dark:[--secondary:hsl(0_0%_18%)] dark:[--border:hsl(0_0%_23%)] dark:[--input:hsl(0_0%_19%)] dark:[--ring:hsl(0_0%_38%)] dark:[--destructive:hsl(0_62%_64%)] dark:[--call-hover:hsl(248_27%_19%)] dark:[--call-window:hsl(0_0%_16%)]";

/** The portal hides its scroll bars; the lists still scroll. */
const NO_BARS =
  "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_*]:[scrollbar-width:none]! [&_*::-webkit-scrollbar]:hidden";

const FOCUS = "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

export const Dialog = DialogPrimitive.Root;

/** Above the signup, which is itself a full-screen dialog at z-300. */
export function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      {/* globals.css hides every other layer while the signup builds, for iPhone Safari's bars.
          Phones keep that; from tablets up the page dims behind the window, as in the portal. */}
      <DialogPrimitive.Overlay
        className={cn("fixed inset-0 isolate z-[310] bg-black/30 backdrop-blur-md sm:visible!", MOTION_OVERLAY)}
      />
      <DialogPrimitive.Content
        className={cn(
          PORTAL_LOOK,
          NO_BARS,
          "fixed top-1/2 left-1/2 z-[310] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 rounded-4xl bg-[var(--call-window)] p-6 text-sm leading-5 text-foreground shadow-xl ring-1 ring-foreground/5 outline-none max-md:max-h-[calc(100dvh-2rem)] max-md:overflow-y-auto max-md:overscroll-contain sm:max-w-md dark:ring-foreground/10 [&_a[href]]:cursor-pointer [&_button:not(:disabled)]:cursor-pointer",
          MOTION_CONTENT,
          className,
        )}
        // Closing goes on to the portal, so a stray tap beside the window must not do it.
        onInteractOutside={(e) => e.preventDefault()}
        {...props}
      >
        {children}
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" size="icon" className="absolute top-4 right-4 size-8 bg-secondary">
            <X />
            <span className="sr-only">Close</span>
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  // Last, or the size class would drop it.
  return <DialogPrimitive.Title className={cn(className, "leading-[1.5]")} {...props} />;
}

export function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-muted-foreground", className)} {...props} />;
}

const VARIANT = {
  default: "",
  outline: "border-border bg-transparent hover:bg-[var(--call-hover)] hover:text-foreground",
  ghost: "hover:bg-[var(--call-hover)] hover:text-foreground",
};
const SIZE = { default: "h-9 gap-1.5 px-3", sm: "h-8 gap-1 px-3", icon: "size-9" };

export function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-4xl border border-transparent bg-clip-padding text-sm leading-5 font-medium whitespace-nowrap transition-all select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        FOCUS,
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-9 w-full min-w-0 rounded-3xl border border-transparent bg-input/50 px-3 py-1 text-base transition-[color,box-shadow,background-color] placeholder:text-muted-foreground md:text-sm",
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "flex min-h-16 w-full resize-none rounded-2xl border border-transparent bg-input/50 px-3 py-3 text-base transition-[color,box-shadow,background-color] placeholder:text-muted-foreground md:text-sm",
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn("flex items-center gap-2 text-sm leading-none font-medium select-none", className)}
      {...props}
    />
  );
}
