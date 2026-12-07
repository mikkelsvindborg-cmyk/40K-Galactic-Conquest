import type { ReactNode } from 'react';
import type { Faction } from '../types';

/**
 * Placeholder faction emblems, drawn on a 100×100 grid with `currentColor`.
 * To use real artwork, set `emblemUrl` on a faction in server/config/campaign.json —
 * the image then replaces the placeholder everywhere. To add another placeholder, add a case here.
 */
function shape(kind: string): ReactNode {
  switch (kind) {
    case 'necron-ankh':
      return (
        <>
          <path fillRule="evenodd" d="M50 6C33 6 24 19 24 32c0 14 12 23 26 23s26-9 26-23C76 19 67 6 50 6Zm0 11c8 0 14 6 14 15 0 8-6 12-14 12s-14-4-14-12c0-9 6-15 14-15Z" />
          <rect x="44" y="52" width="12" height="44" rx="2" />
          <rect x="22" y="58" width="56" height="10" rx="2" />
          <path d="M50 24l6 8-6 8-6-8Z" opacity=".9" />
        </>
      );
    case 'aeldari-gem':
      return (
        <>
          <path fillRule="evenodd" d="M50 5 84 38 50 95 16 38Zm0 19L33 40l17 33 17-33Z" />
          <circle cx="50" cy="42" r="7" />
          <path d="M8 40c6-14 14-22 24-26-8 8-12 16-12 26ZM92 40c-6-14-14-22-24-26 8 8 12 16 12 26Z" opacity=".75" />
        </>
      );
    case 'votann-cog':
      return (
        <>
          <path fillRule="evenodd" d="M80 50A30 30 0 1 1 20 50 30 30 0 1 1 80 50ZM62 50A12 12 0 1 0 38 50 12 12 0 1 0 62 50Z" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <rect key={a} x="42" y="6" width="16" height="20" rx="3" transform={`rotate(${a} 50 50)`} />
          ))}
        </>
      );
    case 'tyranid-claw':
      return (
        <>
          <path d="M50 94C38 70 36 38 50 5c14 33 12 65 0 89Z" />
          <path d="M29 92C14 72 8 44 17 16c16 22 23 52 12 76Z" />
          <path d="M71 92c15-20 21-48 12-76-16 22-23 52-12 76Z" />
        </>
      );
    case 'marine-shield':
      return (
        <path fillRule="evenodd" d="M50 5 87 17v32c0 24-17 38-37 46C30 87 13 73 13 49V17Zm-6 21v18H26v12h18v20h12V56h18V44H56V26Z" />
      );
    case 'contested':
      // two crossed swords
      return (
        <>
          <g transform="rotate(45 50 50)">
            <path d="M46 6h8l2 58H44Z" /><rect x="32" y="62" width="36" height="8" rx="2" /><rect x="46" y="70" width="8" height="22" rx="2" />
          </g>
          <g transform="rotate(-45 50 50)">
            <path d="M46 6h8l2 58H44Z" /><rect x="32" y="62" width="36" height="8" rx="2" /><rect x="46" y="70" width="8" height="22" rx="2" />
          </g>
        </>
      );
    default:
      return <circle cx="50" cy="50" r="34" />;
  }
}

interface EmblemProps {
  faction: Pick<Faction, 'emblem' | 'emblemUrl' | 'color' | 'name'>;
  size?: number;
  color?: string;
  title?: boolean;
}

/** Stand-alone emblem for HTML contexts. */
export function Emblem({ faction, size = 28, color, title = false }: EmblemProps) {
  return (
    <svg
      className="emblem"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ color: color ?? faction.color }}
      role="img"
      aria-label={faction.name}
    >
      {title && <title>{faction.name}</title>}
      {faction.emblemUrl ? <image href={faction.emblemUrl} width="100" height="100" /> : shape(faction.emblem)}
    </svg>
  );
}

/** Emblem positioned inside another SVG (the galactic map), centred on (x, y). */
export function EmblemGlyph({
  faction, x, y, size, color, opacity = 1,
}: { faction: Pick<Faction, 'emblem' | 'emblemUrl'>; x: number; y: number; size: number; color: string; opacity?: number }) {
  const s = size / 100;
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} style={{ color }} opacity={opacity} pointerEvents="none">
      {faction.emblemUrl ? <image href={faction.emblemUrl} width="100" height="100" /> : shape(faction.emblem)}
    </g>
  );
}
