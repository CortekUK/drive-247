'use client';

/**
 * Settings → Branding → Theme (v2, northwind only).
 *
 * Two choices that together make the portal's theme:
 *   - the look, Standard or Glass, and
 *   - light or dark (or follow the device), the same setting as the profile
 *     menu's Dark Mode switch.
 * So Glass comes in a light and a dark version, picked here in one place.
 *
 * Both are controlled by the Branding page: a pick marks the page changed and
 * Save changes keeps it, exactly like the brand colour (Ghulam, Nov 2026: an
 * instant switch beside a greyed-out Save read as not saved). Both are kept in
 * this browser (lib/appearance/portal-look.ts and next-themes), not on the
 * branding row.
 *
 * Glass is the booking site's Template 2 material (frosted, brand-tinted panes
 * with a bright rim, over one photograph), on every page of the portal.
 */

import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

import { SettingsPanel, SettingsSection } from '@/components/settings-v2/settings-kit';
import { useTenant } from '@/contexts/TenantContext';
import { isGlassTenant, type PortalLook } from '@/lib/appearance/portal-look';
import { cn } from '@/lib/utils';

export type PortalMode = 'light' | 'dark' | 'system';

const LOOKS: { id: PortalLook; name: string; blurb: string }[] = [
  { id: 'standard', name: 'Standard', blurb: 'Clean cards on a soft wash of your brand colour.' },
  { id: 'glass', name: 'Glass', blurb: 'Frosted glass cards over a photo tinted with your brand colour.' },
];

const MODES: { id: PortalMode; name: string; icon: typeof Sun }[] = [
  { id: 'light', name: 'Light', icon: Sun },
  { id: 'dark', name: 'Dark', icon: Moon },
  { id: 'system', name: 'Match my device', icon: Monitor },
];

export function PortalThemeSectionV2({
  value,
  onChange,
  mode,
  onModeChange,
  disabled,
}: {
  value: PortalLook;
  onChange: (look: PortalLook) => void;
  mode: PortalMode;
  onModeChange: (mode: PortalMode) => void;
  disabled?: boolean;
}) {
  // Northwind only for now: no other tenant is offered the choice.
  const { tenant } = useTenant();
  const deviceDark = useDeviceDark();
  if (!isGlassTenant(tenant?.slug)) return null;

  // The pictures show the mode that will be used, so "Glass" in dark looks like dark glass.
  const dark = mode === 'dark' || (mode === 'system' && deviceDark);

  return (
    <SettingsSection
      anchor="theme"
      title="Theme"
      description="How your portal looks. Pick a look and light or dark, then press Save changes. It is kept on this device."
    >
      <SettingsPanel>
        <div className="max-w-2xl space-y-5 py-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {LOOKS.map((option) => {
              const selected = value === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => onChange(option.id)}
                  className={cn(
                    'flex flex-col gap-3 rounded-xl border bg-card p-3 text-left outline-none transition-[border-color,box-shadow] duration-200 ease-out',
                    'focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
                    selected ? 'border-primary shadow-[0_0_0_1px_hsl(var(--primary))]' : 'hover:border-foreground/20'
                  )}
                >
                  <ThemePreview look={option.id} dark={dark} />
                  <div className="flex items-start gap-2 px-1 pb-0.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground">{option.name}</div>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{option.blurb}</p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-200 ease-out',
                        selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                      )}
                    >
                      {selected && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="text-sm font-medium text-foreground">Light or dark</div>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Both looks come in light and dark. This is the same switch as Dark Mode in your profile menu.
            </p>
            <div
              role="radiogroup"
              aria-label="Light or dark"
              className="mt-3 inline-flex max-w-full flex-wrap gap-1 rounded-full border bg-card p-1"
            >
              {MODES.map(({ id, name, icon: Icon }) => {
                const selected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => onModeChange(id)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium outline-none transition-colors duration-200 ease-out',
                      'focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
                      selected ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </SettingsPanel>
    </SettingsSection>
  );
}

/** Whether the device is set to dark, for the "Match my device" pictures. */
function useDeviceDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return dark;
}

/** A small picture of the dashboard in each look and mode: a sidebar and three cards. */
function ThemePreview({ look, dark }: { look: PortalLook; dark: boolean }) {
  const glass = look === 'glass';

  // Drawn with fixed colours, so the picture shows the chosen mode whatever the page is in now.
  const ink = dark ? 'rgb(255 255 255 / 0.22)' : 'rgb(15 23 42 / 0.16)';
  const inkSoft = dark ? 'rgb(255 255 255 / 0.12)' : 'rgb(15 23 42 / 0.09)';

  const pane: React.CSSProperties = glass
    ? dark
      ? {
          background: 'linear-gradient(150deg, color-mix(in oklab, hsl(var(--primary)) 16%, rgb(26 28 46 / 0.62)), rgb(26 28 46 / 0.4))',
          backdropFilter: 'blur(10px) saturate(140%)',
          WebkitBackdropFilter: 'blur(10px) saturate(140%)',
          border: '1px solid rgb(255 255 255 / 0.16)',
          boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.2), 0 10px 18px -12px rgb(0 0 0 / 0.7)',
        }
      : {
          background: 'linear-gradient(150deg, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.36))',
          backdropFilter: 'blur(10px) saturate(140%)',
          WebkitBackdropFilter: 'blur(10px) saturate(140%)',
          border: '1px solid rgb(255 255 255 / 0.75)',
          boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.95), 0 10px 18px -12px rgb(30 30 80 / 0.55)',
        }
    : {
        background: dark ? 'rgb(24 25 38)' : '#ffffff',
        border: `1px solid ${dark ? 'rgb(255 255 255 / 0.08)' : 'rgb(15 23 42 / 0.08)'}`,
      };

  // Glass sits on the tinted photo; Standard on the plain brand wash.
  const backdrop: React.CSSProperties = glass
    ? {
        backgroundColor: dark ? '#0c0a1e' : '#ffffff',
        backgroundImage: dark
          ? 'linear-gradient(rgb(12 10 30 / 0.66), rgb(12 10 30 / 0.66)), linear-gradient(color-mix(in oklab, hsl(var(--primary)) 75%, rgb(150 150 170)), color-mix(in oklab, hsl(var(--primary)) 75%, rgb(150 150 170))), url("/themes/glass/backdrop.webp")'
          : 'linear-gradient(rgb(255 255 255 / 0.42), rgb(255 255 255 / 0.42)), linear-gradient(color-mix(in oklab, hsl(var(--primary)) 52%, rgb(206 206 224)), color-mix(in oklab, hsl(var(--primary)) 52%, rgb(206 206 224))), url("/themes/glass/backdrop.webp")',
        backgroundBlendMode: 'normal, color, normal',
        backgroundSize: 'auto, auto, cover',
        backgroundPosition: 'center',
      }
    : {
        backgroundColor: dark ? 'rgb(12 12 20)' : '#f8fafc',
        backgroundImage: 'radial-gradient(120% 90% at 100% 0%, hsl(var(--primary) / 0.14), transparent 60%)',
      };

  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 gap-2 overflow-hidden rounded-lg border p-2 transition-colors duration-300"
      style={backdrop}
    >
      <div className="w-[22%] rounded-md" style={pane}>
        <div className="mx-1.5 mt-2 h-1.5 w-1/2 rounded-full bg-primary/70" />
        <div className="mx-1.5 mt-2 h-1 w-3/4 rounded-full" style={{ background: ink }} />
        <div className="mx-1.5 mt-1.5 h-1 w-2/3 rounded-full" style={{ background: ink }} />
        <div className="mx-1.5 mt-1.5 h-1 w-3/4 rounded-full" style={{ background: ink }} />
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-[38%] rounded-md" style={pane}>
          <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-full w-full p-1.5">
            <path
              d="M0 24 C 15 20, 25 22, 38 15 S 62 14, 74 9 S 92 6, 100 4"
              fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-md p-1.5" style={pane}>
              <div className="h-1 w-2/3 rounded-full" style={{ background: ink }} />
              <div className="mt-1.5 h-1 w-1/2 rounded-full" style={{ background: inkSoft }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
