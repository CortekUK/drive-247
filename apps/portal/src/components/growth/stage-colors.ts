import type { StageColor } from "./growth-store";

/**
 * Stage colours, Notion's nine. Each has a pill (tag), a dot, and a very faint
 * column wash. Written out in full so Tailwind sees every class.
 */
export const STAGE_COLORS: Record<StageColor, { label: string; pill: string; dot: string; wash: string }> = {
  gray: {
    label: "Gray",
    pill: "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-200",
    dot: "bg-zinc-400",
    wash: "bg-zinc-500/[0.035] dark:bg-zinc-400/[0.05]",
  },
  brown: {
    label: "Brown",
    pill: "bg-[#f4eeee] text-[#7a5a48] dark:bg-[#7a5a48]/25 dark:text-[#e0c7b8]",
    dot: "bg-[#a27763]",
    wash: "bg-[#a27763]/[0.05] dark:bg-[#a27763]/[0.07]",
  },
  orange: {
    label: "Orange",
    pill: "bg-orange-100/80 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200",
    dot: "bg-orange-500",
    wash: "bg-orange-500/[0.04] dark:bg-orange-400/[0.06]",
  },
  yellow: {
    label: "Yellow",
    pill: "bg-amber-100/80 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
    dot: "bg-amber-500",
    wash: "bg-amber-500/[0.045] dark:bg-amber-400/[0.06]",
  },
  green: {
    label: "Green",
    pill: "bg-emerald-100/80 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
    dot: "bg-emerald-500",
    wash: "bg-emerald-500/[0.04] dark:bg-emerald-400/[0.06]",
  },
  blue: {
    label: "Blue",
    pill: "bg-sky-100/80 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200",
    dot: "bg-sky-500",
    wash: "bg-sky-500/[0.04] dark:bg-sky-400/[0.06]",
  },
  purple: {
    label: "Purple",
    pill: "bg-violet-100/80 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200",
    dot: "bg-violet-500",
    wash: "bg-violet-500/[0.04] dark:bg-violet-400/[0.06]",
  },
  pink: {
    label: "Pink",
    pill: "bg-pink-100/80 text-pink-800 dark:bg-pink-500/20 dark:text-pink-200",
    dot: "bg-pink-500",
    wash: "bg-pink-500/[0.04] dark:bg-pink-400/[0.06]",
  },
  red: {
    label: "Red",
    pill: "bg-red-100/80 text-red-800 dark:bg-red-500/20 dark:text-red-200",
    dot: "bg-red-500",
    wash: "bg-red-500/[0.04] dark:bg-red-400/[0.06]",
  },
};

export const STAGE_COLOR_ORDER: StageColor[] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];
