import { useId } from "react";

/**
 * Brand marks for Growth's two connections, inline (no third-party request,
 * shown unaltered, in each brand's own colours). Sized by the caller.
 * `aria-hidden`: every place they appear also says "Meta" / "Google" in text.
 */

/** Meta's infinity mark, in Meta blue. */
export function MetaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#0668E1"
        d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"
      />
    </svg>
  );
}

/** Facebook's round "f", for "Continue with Facebook". */
export function FacebookMark({ className }: { className?: string }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={clip}>
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <circle cx="12" cy="12" r="12" fill="#0866FF" />
      <path
        clipPath={`url(#${clip})`}
        fill="#fff"
        d="M13.6 24v-9h2.9l.45-3.1H13.6V9.9c0-.9.3-1.55 1.6-1.55h1.85V5.6c-.32-.05-1.4-.15-2.65-.15-2.6 0-4.2 1.6-4.2 4.45v2h-2.9V15h2.9v9z"
      />
    </svg>
  );
}

/** The Google Ads mark: a yellow and a blue stroke, and a green dot. */
export function GoogleAdsMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M5.6 18.2 11.2 6.4" stroke="#FBBC04" strokeWidth="5.4" strokeLinecap="round" />
      <path d="M12.6 6.2l6 12" stroke="#4285F4" strokeWidth="5.4" strokeLinecap="round" />
      <circle cx="5.6" cy="18.2" r="2.7" fill="#34A853" />
    </svg>
  );
}

/** The "by hand" mark: a simple person outline, since it is not a brand. */
export function ByHandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
    </svg>
  );
}

export function SourceMark({ source, className }: { source: "meta" | "google" | "by_hand"; className?: string }) {
  if (source === "meta") return <MetaMark className={className} />;
  if (source === "google") return <GoogleAdsMark className={className} />;
  return <ByHandMark className={className} />;
}

export const SOURCE_LABEL = { meta: "Meta", google: "Google", by_hand: "By hand" } as const;
