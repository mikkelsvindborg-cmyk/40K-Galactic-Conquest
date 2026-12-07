import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Faction, Planet, Territory } from '../types';
import { CONTESTED, CONTESTED_ID } from '../contested';
import { EmblemGlyph, Emblem } from './Emblem';

/** World coordinate space of the map (planet x/y in the config live in this space). */
const WORLD_W = 1600;
const WORLD_H = 1000;
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 6;

export interface MapSelection {
  planetId: string | null;
  territoryId: string | null;
}

interface Cam { cx: number; cy: number; zoom: number }

interface Props {
  planets: Planet[];
  lanes: [string, string][];
  factions: Faction[];
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  flash: { territoryId: string; key: number } | null;
  highlightFactionId: string | null;
  /** Width in px of the overlay panel on the right; the focused planet is centred in the remaining space. */
  panelInset: number;
  /** Increment to force the camera to re-focus the current selection. */
  focusRequest: number;
}

/* ---------- geometry helpers ---------- */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function wedgePath(r: number, a0: number, a1: number): string {
  const x0 = r * Math.cos(a0), y0 = r * Math.sin(a0);
  const x1 = r * Math.cos(a1), y1 = r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M0 0L${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z`;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitName(name: string): string[] {
  if (name.length < 13 || !name.includes(' ')) return [name];
  const words = name.split(' ');
  let best = 1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (diff < bestDiff) { best = i; bestDiff = diff; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/* ---------- static backdrop (never re-renders while panning) ---------- */

const Backdrop = memo(function Backdrop() {
  const stars = useMemo(() => {
    const rnd = mulberry32(40001);
    return Array.from({ length: 340 }, () => ({
      x: -600 + rnd() * 2800,
      y: -450 + rnd() * 1900,
      r: 0.35 + rnd() ** 3 * 1.7,
      o: 0.25 + rnd() * 0.65,
      twinkle: rnd() < 0.22,
      delay: rnd() * 6,
      tint: rnd() < 0.18 ? '#ffd9a8' : rnd() < 0.3 ? '#a8c4ff' : '#ffffff',
    }));
  }, []);

  return (
    <g pointerEvents="none">
      <rect x="-1400" y="-1000" width="4400" height="3000" fill="url(#space)" />
      {/* nebulae */}
      <ellipse cx="260" cy="170" rx="520" ry="300" fill="url(#neb-indigo)" />
      <ellipse cx="1380" cy="820" rx="560" ry="320" fill="url(#neb-magenta)" />
      <ellipse cx="1280" cy="120" rx="460" ry="260" fill="url(#neb-teal)" />
      <ellipse cx="360" cy="860" rx="500" ry="280" fill="url(#neb-amber)" />
      {stars.map((s, i) => (
        <circle
          key={i} cx={s.x} cy={s.y} r={s.r} fill={s.tint} opacity={s.o}
          className={s.twinkle ? 'star-twinkle' : undefined}
          style={s.twinkle ? { animationDelay: `${s.delay}s` } : undefined}
        />
      ))}
      {/* tactical overlay */}
      <g fill="none" stroke="#8fa8ff" strokeOpacity="0.09" strokeWidth="1">
        {[250, 430, 640].map((r) => (
          <ellipse key={r} cx="800" cy="500" rx={r * 1.12} ry={r * 0.7} strokeDasharray="2 9" />
        ))}
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          return <line key={i} x1={800 + Math.cos(a) * 140} y1={500 + Math.sin(a) * 90} x2={800 + Math.cos(a) * 780} y2={500 + Math.sin(a) * 500} />;
        })}
      </g>
      {/* soft glow at the heart of the realm (Macragge sits here) */}
      <circle cx="800" cy="500" r="190" fill="url(#core-glow)" />
      {/* frame */}
      <g fill="none" stroke="#c9a45c" strokeOpacity="0.45" strokeWidth="2">
        <path d="M24 70V24H70M1530 24H1576V70M1576 930V976H1530M70 976H24V930" />
      </g>
    </g>
  );
});

const Lanes = memo(function Lanes({ planets, lanes }: { planets: Planet[]; lanes: [string, string][] }) {
  const byId = useMemo(() => new Map(planets.map((p) => [p.id, p])), [planets]);
  return (
    <g fill="none" pointerEvents="none">
      {lanes.map(([a, b], i) => {
        const p = byId.get(a), q = byId.get(b);
        if (!p || !q) return null;
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        const dx = q.x - p.x, dy = q.y - p.y;
        const len = Math.hypot(dx, dy);
        const off = (i % 2 ? 1 : -1) * len * 0.07;
        const cx = mx - (dy / len) * off, cy = my + (dx / len) * off;
        const d = `M${p.x} ${p.y}Q${cx} ${cy} ${q.x} ${q.y}`;
        return (
          <g key={`${a}-${b}`}>
            <path d={d} stroke="#6f8cff" strokeOpacity="0.07" strokeWidth="7" />
            <path d={d} className="lane" stroke="#9fb6ff" strokeOpacity="0.38" strokeWidth="1.4" strokeDasharray="5 8" />
          </g>
        );
      })}
    </g>
  );
});

/* ---------- planets ---------- */

interface PlanetNodeProps {
  planet: Planet;
  factionById: Map<string, Faction>;
  planetSelected: boolean;
  selectedTerritoryId: string | null;
  hoverTerritoryId: string | null;
  highlightFactionId: string | null;
  flashTerritoryId: string | null;
  flashKey: number;
  showNames: boolean;
  onPlanetClick: (p: Planet) => void;
  onTerritoryClick: (p: Planet, t: Territory) => void;
  onTerritoryHover: (p: Planet, t: Territory | null) => void;
}

const PlanetNode = memo(function PlanetNode(props: PlanetNodeProps) {
  const {
    planet, factionById, planetSelected, selectedTerritoryId, hoverTerritoryId,
    highlightFactionId, flashTerritoryId, flashKey, showNames,
    onPlanetClick, onTerritoryClick, onTerritoryHover,
  } = props;
  const R = planet.radius;
  const n = planet.territories.length;
  const step = (Math.PI * 2) / n;

  // Dominant faction → banner
  const counts = new Map<string, number>();
  planet.territories.forEach((t) => { if (t.ownerId) counts.set(t.ownerId, (counts.get(t.ownerId) ?? 0) + 1); });
  let dominant: string | null = null;
  counts.forEach((c, id) => { if (c > n / 2) dominant = id; });
  const dominantFaction = dominant ? factionById.get(dominant) : undefined;
  const fullControl = dominantFaction && counts.get(dominantFaction.id) === n;
  const glowColor = dominantFaction?.color ?? '#8fa8ff';

  // draw the selected / hovered wedge last so its outline sits on top
  const order = planet.territories.map((t, i) => ({ t, i }));
  order.sort((a, b) => Number(a.t.id === selectedTerritoryId) - Number(b.t.id === selectedTerritoryId));

  const dim = (ownerId: string | null) => highlightFactionId !== null && ownerId !== highlightFactionId;

  return (
    <g transform={`translate(${planet.x} ${planet.y})`} className={planetSelected ? 'planet is-selected' : 'planet'}>
      <circle r={R + 26} fill={glowColor} opacity={fullControl ? 0.2 : 0.11} filter="url(#blur-lg)" pointerEvents="none" />
      <circle r={R + 7} fill="none" stroke={glowColor} strokeOpacity={planetSelected ? 0.9 : 0.4} strokeWidth="1.5" className="planet-ring" onClick={(e) => { e.stopPropagation(); onPlanetClick(planet); }} style={{ cursor: 'pointer' }} />
      {planetSelected && <circle r={R + 13} fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.2" strokeDasharray="3 7" className="select-ring" pointerEvents="none" />}
      <circle r={R} fill="#0a0f1d" />

      {order.map(({ t, i }) => {
        const a0 = -Math.PI / 2 + i * step;
        const a1 = a0 + step;
        const mid = (a0 + a1) / 2;
        const owner = factionById.get(t.ownerId ?? CONTESTED_ID);
        if (!owner) return null;
        const isContested = t.ownerId === null;
        const d = wedgePath(R, a0, a1);
        const cx = Math.cos(mid) * R * 0.6;
        const cy = Math.sin(mid) * R * 0.6;
        const isSel = t.id === selectedTerritoryId;
        const isHover = t.id === hoverTerritoryId;
        const lines = splitName(t.name);
        const nameFs = R * 0.1;
        return (
          <g key={t.id} opacity={dim(t.ownerId) ? 0.22 : 1} className="territory">
            <path
              d={d} fill={owner.color} fillOpacity={isHover || isSel ? 0.98 : 0.8}
              stroke="#050810" strokeWidth="2.4" strokeLinejoin="round"
              className="wedge" style={{ cursor: 'pointer' }}
              onClick={(e) => { e.stopPropagation(); onTerritoryClick(planet, t); }}
              onPointerEnter={() => onTerritoryHover(planet, t)}
              onPointerLeave={() => onTerritoryHover(planet, null)}
            />
            {isContested && (
              <>
                <path d={d} fill="url(#hatch)" pointerEvents="none" />
                <path d={d} fill="none" stroke="#ecd59b" strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="5 5" strokeLinejoin="round" className="contested-edge" pointerEvents="none" />
              </>
            )}
            <EmblemGlyph faction={owner} x={cx} y={cy - (showNames ? R * 0.05 : 0)} size={R * (showNames ? 0.34 : 0.44)} color="#04060c" opacity={0.78} />
            {showNames && lines.map((ln, k) => (
              <text
                key={k} x={cx} y={cy + R * 0.2 + k * nameFs * 1.15} textAnchor="middle"
                fontSize={nameFs} className="wedge-name" pointerEvents="none"
              >{ln}</text>
            ))}
            {isSel && <path d={d} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" className="wedge-selected" pointerEvents="none" />}
            {flashTerritoryId === t.id && (
              <g key={flashKey} pointerEvents="none">
                <path d={d} fill="#fff" className="wedge-flash" />
                <circle cx={cx} cy={cy} r={R * 0.3} fill="none" stroke={owner.color} strokeWidth="3" className="shockwave" />
                <circle cx={cx} cy={cy} r={R * 0.3} fill="none" stroke="#fff" strokeWidth="1.5" className="shockwave shockwave-2" />
              </g>
            )}
          </g>
        );
      })}

      <circle r={R} fill="url(#rock-tex)" filter="url(#rock)" opacity="0.5" pointerEvents="none" />
      <circle r={R} fill="url(#planet-shade)" pointerEvents="none" />
      <circle r={R} fill="none" stroke="#dfe7ff" strokeOpacity="0.28" strokeWidth="1.2" pointerEvents="none" />

      {dominantFaction && (
        <g transform={`translate(${R * 0.66} ${-R * 0.76})`} pointerEvents="none" className="banner">
          <line x1="0" y1="0" x2="0" y2={-52} stroke="#c9a45c" strokeWidth="2.2" />
          <circle cx="0" cy={-53} r="2.8" fill="#c9a45c" />
          <path d="M1.5 -48H38L31 -32L38 -16H1.5Z" fill={dominantFaction.color} stroke="#050810" strokeWidth="1.4" strokeLinejoin="round" />
          <EmblemGlyph faction={dominantFaction} x={16} y={-32} size={17} color="#04060c" opacity={0.85} />
        </g>
      )}

      <g
        transform={`translate(0 ${R + 24})`} style={{ cursor: 'pointer' }}
        onClick={(e) => { e.stopPropagation(); onPlanetClick(planet); }}
      >
        <text textAnchor="middle" className="planet-name" fontSize="15">{planet.name}</text>
        <text textAnchor="middle" y="13" className="planet-system" fontSize="8.5">{planet.system.toUpperCase()}</text>
        <g transform={`translate(${-(n * 10) / 2 + 1} 21)`}>
          {planet.territories.map((t, i) => (
            <rect key={t.id} x={i * 10} y="0" width="8" height="4.5" rx="1" fill={factionById.get(t.ownerId ?? CONTESTED_ID)?.color} stroke="#050810" strokeWidth="0.8" />
          ))}
        </g>
      </g>
    </g>
  );
});

/* ---------- the map ---------- */

export default function GalaxyMap({
  planets, lanes, factions, selection, onSelect, flash, highlightFactionId, panelInset, focusRequest,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<Cam>({ cx: 800, cy: 500, zoom: 1 });
  const camRef = useRef(cam);
  const targetRef = useRef(cam);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null>(null);
  const suppressClick = useRef(false);
  const [hover, setHover] = useState<{ planetId: string; territoryId: string } | null>(null);
  const initialised = useRef(false);

  const factionById = useMemo(() => new Map([...factions, CONTESTED].map((f) => [f.id, f])), [factions]);
  const base = size.w ? Math.min(size.w / WORLD_W, size.h / WORLD_H) * 0.96 : 1;
  const scaleOf = useCallback((zoom: number) => base * zoom, [base]);

  /* size tracking */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* camera animation */
  const animateTo = useCallback((t: Cam, instant = false) => {
    targetRef.current = t;
    if (instant) {
      camRef.current = t;
      setCam(t);
      return;
    }
    if (rafRef.current !== null) return;
    const tick = () => {
      const c = camRef.current, tg = targetRef.current;
      const k = 0.17;
      let next: Cam = {
        cx: c.cx + (tg.cx - c.cx) * k,
        cy: c.cy + (tg.cy - c.cy) * k,
        zoom: c.zoom * Math.pow(tg.zoom / c.zoom, k),
      };
      const done = Math.abs(next.cx - tg.cx) < 0.25 && Math.abs(next.cy - tg.cy) < 0.25 && Math.abs(next.zoom / tg.zoom - 1) < 0.002;
      if (done) next = tg;
      camRef.current = next;
      setCam(next);
      rafRef.current = done ? null : requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  const fitCam = useCallback((): Cam => {
    const s = scaleOf(1);
    return { cx: WORLD_W / 2 + panelInset / 2 / s, cy: WORLD_H / 2, zoom: 1 };
  }, [panelInset, scaleOf]);

  const focusPlanetCam = useCallback((p: Planet): Cam => {
    const zoom = clamp((0.56 * size.h) / (2 * p.radius) / base, 1.2, MAX_ZOOM);
    const s = scaleOf(zoom);
    return { cx: p.x + panelInset / 2 / s, cy: p.y + p.radius * 0.28, zoom };
  }, [size.h, base, panelInset, scaleOf]);

  /* follow the selection (set from the map or from outside) */
  const selPlanetId = selection.planetId;
  useEffect(() => {
    if (!size.w) return;
    const planet = selPlanetId ? planets.find((p) => p.id === selPlanetId) : undefined;
    const target = planet ? focusPlanetCam(planet) : fitCam();
    animateTo(target, !initialised.current);
    initialised.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selPlanetId, focusRequest, size.w, size.h, panelInset]);

  /* wheel zoom toward cursor */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const t = targetRef.current;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const zoom = clamp(t.zoom * Math.exp(-dy * 0.0016), MIN_ZOOM, MAX_ZOOM);
      const s0 = scaleOf(t.zoom), s1 = scaleOf(zoom);
      const wx = t.cx + (px - rect.width / 2) / s0;
      const wy = t.cy + (py - rect.height / 2) / s0;
      animateTo({ cx: wx - (px - rect.width / 2) / s1, cy: wy - (py - rect.height / 2) / s1, zoom });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [animateTo, scaleOf]);

  /* drag to pan */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    suppressClick.current = false;
    dragRef.current = { x: e.clientX, y: e.clientY, cx: camRef.current.cx, cy: camRef.current.cy, moved: false, id: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (tipRef.current) tipRef.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      suppressClick.current = true;
      wrapRef.current?.setPointerCapture(d.id);
      setHover(null);
    }
    const s = scaleOf(camRef.current.zoom);
    const next = {
      cx: clamp(d.cx - dx / s, -250, 1850),
      cy: clamp(d.cy - dy / s, -250, 1250),
      zoom: camRef.current.zoom,
    };
    if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    targetRef.current = next;
    camRef.current = next;
    setCam(next);
  };
  const onPointerUp = () => {
    const d = dragRef.current;
    if (d?.moved) wrapRef.current?.releasePointerCapture(d.id);
    dragRef.current = null;
  };

  /* selection handlers (stable identities so planets stay memoised) */
  const onPlanetClick = useCallback((p: Planet) => {
    if (suppressClick.current) return;
    onSelect({ planetId: p.id, territoryId: null });
  }, [onSelect]);
  const onTerritoryClick = useCallback((p: Planet, t: Territory) => {
    if (suppressClick.current) return;
    onSelect({ planetId: p.id, territoryId: t.id });
  }, [onSelect]);
  const onTerritoryHover = useCallback((p: Planet, t: Territory | null) => {
    if (dragRef.current?.moved) return;
    setHover(t ? { planetId: p.id, territoryId: t.id } : null);
  }, []);
  const onBackgroundClick = () => {
    if (suppressClick.current) return;
    if (selection.planetId || selection.territoryId) onSelect({ planetId: null, territoryId: null });
  };

  const zoomBy = (f: number) => {
    const t = targetRef.current;
    animateTo({ ...t, zoom: clamp(t.zoom * f, MIN_ZOOM, MAX_ZOOM) });
  };

  /* view box */
  const s = scaleOf(cam.zoom);
  const vw = size.w / s, vh = size.h / s;
  const viewBox = size.w ? `${cam.cx - vw / 2} ${cam.cy - vh / 2} ${vw} ${vh}` : `0 0 ${WORLD_W} ${WORLD_H}`;
  const detailPlanetId = cam.zoom > 1.7 ? selection.planetId : null;

  const hovered = hover ? planets.find((p) => p.id === hover.planetId)?.territories.find((t) => t.id === hover.territoryId) : undefined;
  const hoveredPlanet = hover ? planets.find((p) => p.id === hover.planetId) : undefined;
  const hoveredOwner = hovered ? factionById.get(hovered.ownerId ?? CONTESTED_ID) : undefined;

  return (
    <div
      ref={wrapRef} className="galaxy"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
    >
      <svg className="galaxy-svg" width="100%" height="100%" viewBox={viewBox} onClick={onBackgroundClick} role="application" aria-label="Galactic map">
        <defs>
          <radialGradient id="space" cx="50%" cy="50%" r="70%">
            <stop offset="0" stopColor="#0c1224" /><stop offset="0.55" stopColor="#070a16" /><stop offset="1" stopColor="#03040a" />
          </radialGradient>
          <radialGradient id="neb-indigo"><stop offset="0" stopColor="#5a4bff" stopOpacity="0.2" /><stop offset="1" stopColor="#5a4bff" stopOpacity="0" /></radialGradient>
          <radialGradient id="neb-magenta"><stop offset="0" stopColor="#c43bb0" stopOpacity="0.17" /><stop offset="1" stopColor="#c43bb0" stopOpacity="0" /></radialGradient>
          <radialGradient id="neb-teal"><stop offset="0" stopColor="#19b8c7" stopOpacity="0.13" /><stop offset="1" stopColor="#19b8c7" stopOpacity="0" /></radialGradient>
          <radialGradient id="neb-amber"><stop offset="0" stopColor="#d98a2b" stopOpacity="0.1" /><stop offset="1" stopColor="#d98a2b" stopOpacity="0" /></radialGradient>
          <radialGradient id="core-glow"><stop offset="0.3" stopColor="#4b7aff" stopOpacity="0.28" /><stop offset="1" stopColor="#4b7aff" stopOpacity="0" /></radialGradient>
          <radialGradient id="planet-shade" cx="34%" cy="28%" r="85%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.05" />
            <stop offset="0.7" stopColor="#000" stopOpacity="0.25" />
            <stop offset="1" stopColor="#000" stopOpacity="0.72" />
          </radialGradient>
          <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#0b1020" fillOpacity="0.55" /><line x1="0" y1="0" x2="0" y2="9" stroke="#fff" strokeOpacity="0.22" strokeWidth="2.4" /></pattern>
          <pattern id="rock-tex" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#000" /></pattern>
          <filter id="rock" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.9 -0.7" result="dark" />
            <feComposite in="dark" in2="SourceGraphic" operator="in" />
          </filter>
          <filter id="blur-lg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
        </defs>

        <Backdrop />
        <Lanes planets={planets} lanes={lanes} />
        {planets.map((p) => (
          <PlanetNode
            key={p.id}
            planet={p}
            factionById={factionById}
            planetSelected={selection.planetId === p.id}
            selectedTerritoryId={selection.planetId === p.id ? selection.territoryId : null}
            hoverTerritoryId={hover?.planetId === p.id ? hover.territoryId : null}
            highlightFactionId={highlightFactionId}
            flashTerritoryId={flash && p.territories.some((t) => t.id === flash.territoryId) ? flash.territoryId : null}
            flashKey={flash?.key ?? 0}
            showNames={detailPlanetId === p.id}
            onPlanetClick={onPlanetClick}
            onTerritoryClick={onTerritoryClick}
            onTerritoryHover={onTerritoryHover}
          />
        ))}
      </svg>

      <div className="galaxy-vignette" />

      <div ref={tipRef} className={hovered ? 'map-tooltip show' : 'map-tooltip'}>
        {hovered && hoveredOwner && hoveredPlanet && (
          <>
            <div className="tip-title">{hovered.name}</div>
            <div className="tip-sub">{hoveredPlanet.name} · {hovered.code}</div>
            <div className="tip-owner" style={{ color: hoveredOwner.color }}>
              <Emblem faction={hoveredOwner} size={16} /> {hoveredOwner.name}
            </div>
            {hovered.ownerId === null && <div className="tip-contested">Unclaimed: the winner of a battle here takes it</div>}
          </>
        )}
      </div>

      <div className="map-controls" style={{ right: panelInset + 18 }}>
        <button className="icon-btn" title="Zoom in" onClick={() => zoomBy(1.4)}>+</button>
        <button className="icon-btn" title="Zoom out" onClick={() => zoomBy(1 / 1.4)}>−</button>
        <button
          className="icon-btn" title="Show whole sector"
          onClick={() => { onSelect({ planetId: null, territoryId: null }); animateTo(fitCam()); }}
        >⌖</button>
      </div>
    </div>
  );
}
