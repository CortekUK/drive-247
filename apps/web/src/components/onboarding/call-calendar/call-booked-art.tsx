/**
 * The portal's "call booked" picture (illustrations-v2/scenes/onboarding-call.tsx
 * and the few pieces of its scene-kit it draws with), in Drive247's own indigo.
 * Static art: nothing a person typed is ever put into it.
 */
import { cn } from "@/lib/utils";

type Pal = { ink: string; card: string; lite: string; acc: string; soft: string; onAcc: string };

const pal = (dark: boolean): Pal => ({
  ink: dark ? "#d4d4d4" : "#111114",
  card: dark ? "hsl(0 0% 16%)" : "#ffffff",
  lite: dark ? "#3a3a3a" : "#e4e4e7",
  acc: dark ? "hsl(248 61% 72%)" : "hsl(248 68% 51%)",
  soft: dark ? "hsl(248 68% 54% / 0.2)" : "hsl(248 68% 51% / 0.1)",
  onAcc: dark ? "hsl(0 0% 10%)" : "#ffffff",
});

const tick = (x: number, y: number, color: string, w: number) =>
  `<path d="M${x} ${y} l4 4 l7 -8" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const avatar = (x: number, y: number, r: number, p: Pal, skin = "#d9a88a", hair = "#1f2040") =>
  `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${p.soft}"/><circle cy="${-r * 0.18}" r="${r * 0.38}" fill="${skin}"/><path d="M${-r * 0.65} ${r * 0.72} Q0 ${r * 0.05} ${r * 0.65} ${r * 0.72}" fill="${p.acc}" opacity=".9"/><path d="M${-r * 0.38} ${-r * 0.3} Q${-r * 0.36} ${-r * 0.66} 0 ${-r * 0.66} Q${r * 0.36} ${-r * 0.66} ${r * 0.38} ${-r * 0.3} Q${r * 0.18} ${-r * 0.48} 0 ${-r * 0.48} Q${-r * 0.18} ${-r * 0.48} ${-r * 0.38} ${-r * 0.3}Z" fill="${hair}"/></g>`;

const sparkle = (x: number, y: number, r: number, fill: string) =>
  `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z" fill="${fill}"/>`;

function art(dark: boolean): string {
  const p = pal(dark);
  const S = `stroke="${p.ink}" stroke-width="2.2" stroke-linejoin="round"`;
  // The calendar page: 5 x 3 day cells, one of them the booked day.
  const cells: string[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 122 + col * 26;
      const y = 80 + row * 22;
      cells.push(
        row === 1 && col === 2
          ? `<rect x="${x - 3}" y="${y - 3}" width="22" height="18" rx="5" fill="${p.acc}"/>${tick(x + 3, y + 6, p.onAcc, 2.2)}`
          : `<rect x="${x}" y="${y}" width="16" height="12" rx="3" fill="${p.lite}"/>`,
      );
    }
  }
  return `
    <ellipse cx="188" cy="170" rx="118" ry="6" fill="#000" opacity="${dark ? 0.35 : 0.05}"/>
    <rect x="104" y="40" width="160" height="124" rx="14" fill="${p.card}" ${S}/>
    <path d="M104 54 Q104 40 118 40 H250 Q264 40 264 54 V66 H104 Z" fill="${p.acc}" ${S}/>
    <rect x="134" y="30" width="8" height="20" rx="4" fill="${p.card}" ${S}/>
    <rect x="226" y="30" width="8" height="20" rx="4" fill="${p.card}" ${S}/>
    ${cells.join("")}
    <rect x="236" y="104" width="84" height="54" rx="12" fill="${p.card}" ${S}/>
    ${avatar(262, 131, 14, p)}
    <rect x="283" y="120" width="26" height="5" rx="2.5" fill="${p.lite}"/>
    <rect x="283" y="130" width="18" height="5" rx="2.5" fill="${p.lite}"/>
    <circle cx="304" cy="148" r="4" fill="${p.acc}"/>
    ${sparkle(90, 52, 7, p.acc)}
    ${sparkle(296, 84, 5, p.acc)}
    ${sparkle(84, 132, 4, p.soft)}
  `;
}

function Scene({ dark }: { dark: boolean }) {
  return (
    <svg
      viewBox="70 22 262 158"
      aria-hidden="true"
      className={cn("h-auto w-full", dark ? "hidden dark:block" : "dark:hidden")}
      dangerouslySetInnerHTML={{ __html: art(dark) }}
    />
  );
}

export function CallBookedArt({ className }: { className?: string }) {
  return (
    <div className={cn("mx-auto w-full", className)}>
      <Scene dark={false} />
      <Scene dark />
    </div>
  );
}
