import './logo-loader.css';

/** Every copy turns in step, so one screen handing over to the next does not
 *  make the ring jump back to its start. */
function keepInStep(el: HTMLDivElement | null) {
  el?.getAnimations?.({ subtree: true }).forEach((a) => {
    a.startTime = 0;
  });
}

/** The Drive247 logo loader, as on signup and the operator portal (Hamza, 23 Dec 2026). */
export function LogoLoader() {
  return (
    <div aria-hidden ref={keepInStep} className="logo-loader">
      <span className="logo-loader-ring" />
      <span className="logo-loader-mark">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/apple-touch-icon.png" alt="" width={180} height={180} />
      </span>
    </div>
  );
}

/**
 * The whole screen while the customer portal works out who is signed in. No
 * outline of the portal: showing its menu to someone about to be sent to sign in
 * would tell a stranger an account exists (portal-boot.tsx).
 */
export function LogoLoaderScreen({ label = 'Loading your account…' }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-brand-cream px-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-4">
        <LogoLoader />
        <p className="text-sm text-brand-text-subtle" role="status" aria-live="polite">
          {label}
        </p>
      </div>
    </div>
  );
}
