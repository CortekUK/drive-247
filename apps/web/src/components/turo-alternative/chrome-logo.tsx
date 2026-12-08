/**
 * The Google Chrome logo, flat, drawn from its geometry: three segments bounded by lines tangent to
 * the white ring, and the blue centre. Used only beside the link to the Turo Sync extension on the
 * Chrome Web Store, to say where it installs.
 */
export function ChromeLogo(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden focusable="false" {...props}>
      <path fill="#EA4335" d="M24 14h19.6A22 22 0 0 0 5.54 12.03L15.34 29A10 10 0 0 1 24 14z" />
      <path fill="#34A853" d="M15.34 29L5.54 12.03A22 22 0 0 0 22.86 45.97L32.66 29a10 10 0 0 1-17.32 0z" />
      <path fill="#FBBC04" d="M32.66 29l-9.8 16.97A22 22 0 0 0 43.6 14H24a10 10 0 0 1 8.66 15z" />
      <circle cx="24" cy="24" r="10" fill="#fff" />
      <circle cx="24" cy="24" r="8" fill="#1A73E8" />
    </svg>
  );
}
