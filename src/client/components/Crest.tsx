import { memo } from 'react';
import type { Club } from '../../shared/types.ts';
import { useCatalog } from '../lib/catalog.ts';
import { Flag } from './Flag.tsx';

// Procedurally generated club badges (no trademarked crests are used).
// The shape and pattern are derived from the club id so every club keeps
// a stable, distinct look.

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

const SHAPES = [
  // classic shield
  'M50 4 L92 16 L92 52 C92 76 72 92 50 98 C28 92 8 76 8 52 L8 16 Z',
  // rounded shield
  'M14 8 H86 Q92 8 92 14 V56 C92 78 70 94 50 98 C30 94 8 78 8 56 V14 Q8 8 14 8 Z',
  // circle
  'M50 4 A46 46 0 1 1 49.99 4 Z',
  // pointed bottom badge
  'M10 10 H90 V58 L50 98 L10 58 Z',
  // octagon
  'M30 4 H70 L96 30 V70 L70 96 H30 L4 70 V30 Z',
];

type Pattern = 'solid' | 'stripes' | 'halves' | 'sash' | 'hoops' | 'chevron';
const PATTERNS: Pattern[] = ['solid', 'stripes', 'halves', 'sash', 'hoops', 'chevron', 'solid'];

function patternShapes(p: Pattern, color: string) {
  switch (p) {
    case 'stripes':
      return [20, 44, 68].map((x) => <rect key={x} x={x} y={0} width={12} height={100} fill={color} />);
    case 'halves':
      return <rect x={50} y={0} width={50} height={100} fill={color} />;
    case 'sash':
      return <polygon points="0,18 18,0 100,82 82,100" fill={color} />;
    case 'hoops':
      return [22, 46, 70].map((y) => <rect key={y} x={0} y={y} width={100} height={11} fill={color} />);
    case 'chevron':
      return <polygon points="0,40 50,66 100,40 100,56 50,82 0,56" fill={color} />;
    default:
      return null;
  }
}

export const ClubBadge = memo(function ClubBadge({ club, size = 40, title }: { club: Club; size?: number; title?: string }) {
  const h = hash(club.id);
  const shape = SHAPES[h % SHAPES.length];
  const pattern = PATTERNS[(h >>> 4) % PATTERNS.length];
  const [primary, secondary] = club.colors;
  const lp = luminance(primary);
  const ls = luminance(secondary);
  // Keep a readable code: put it on a plate of the contrasting colour.
  const plate = secondary;
  const text = luminance(plate) > 0.45 ? '#0b0f1a' : '#ffffff';
  const clip = `cl-${club.id}`;
  const border = Math.abs(lp - ls) < 0.08 ? (lp > 0.5 ? '#0b0f1a' : '#ffffff') : secondary;
  const code = club.short.length > 4 ? club.short.slice(0, 4) : club.short;
  const fontSize = code.length >= 4 ? 19 : 23;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? club.name} className="crest">
      <title>{title ?? club.name}</title>
      <defs>
        <clipPath id={clip}>
          <path d={shape} />
        </clipPath>
        <linearGradient id={`${clip}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={primary} />
        {patternShapes(pattern, secondary)}
        <rect x="14" y="39" width="72" height="26" rx="5" fill={plate} opacity="0.96" />
        <rect width="100" height="100" fill={`url(#${clip}-g)`} />
      </g>
      <path d={shape} fill="none" stroke={border} strokeWidth="4" opacity="0.9" />
      <text
        x="50"
        y="52.5"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Kanit, Inter, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize={fontSize}
        fill={text}
        letterSpacing="0.5"
      >
        {code}
      </text>
    </svg>
  );
});

/** Club badge for a club id, or a flag when the ref is "nat:<code>". */
export function TeamMark({ teamRef, size = 40 }: { teamRef: string; size?: number }) {
  const cat = useCatalog();
  if (teamRef.startsWith('nat:')) {
    const code = teamRef.slice(4);
    return <Flag code={code} size={size} title={cat.nation(code)} />;
  }
  const club = cat.club(teamRef);
  if (!club) return null;
  return <ClubBadge club={club} size={size} />;
}

export function teamName(cat: ReturnType<typeof useCatalog>, ref: string): string {
  if (ref.startsWith('nat:')) return cat.nation(ref.slice(4));
  return cat.club(ref)?.name ?? ref;
}
