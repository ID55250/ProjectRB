import { memo } from 'react';
import { JERSEY_COLORS } from '../../shared/modes.ts';

function textOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? '#0b0f1a' : '#ffffff';
}

/** Player avatar: a shirt in the player's kit colour with their initial or a number. */
export const Jersey = memo(function Jersey({
  color,
  label,
  size = 44,
  hex,
  trim,
}: {
  color?: number;
  label: string;
  size?: number;
  hex?: string;
  trim?: string;
}) {
  const fill = hex ?? JERSEY_COLORS[(color ?? 0) % JERSEY_COLORS.length];
  const ink = textOn(fill);
  const t = trim ?? (ink === '#ffffff' ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)');
  const text = [...label].slice(0, 2).join('');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="jersey">
      <path
        d="M22 6 L10 11 L3 24 L12 29 L15 25 L15 58 L49 58 L49 25 L52 29 L61 24 L54 11 L42 6 C40 11 36 13 32 13 C28 13 24 11 22 6 Z"
        fill={fill}
        stroke="rgba(0,0,0,0.35)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M22 6 C24 11 28 13 32 13 C36 13 40 11 42 6" fill="none" stroke={t} strokeWidth="3" />
      <path d="M10 11 L3 24 L12 29 L15 25" fill="none" stroke={t} strokeWidth="2" />
      <path d="M54 11 L61 24 L52 29 L49 25" fill="none" stroke={t} strokeWidth="2" />
      <text
        x="32"
        y="40"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Kanit, Inter, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize={text.length > 1 ? 19 : 23}
        fill={ink}
      >
        {text}
      </text>
    </svg>
  );
});

export function initialOf(name: string): string {
  const ch = [...name.trim()][0] ?? '?';
  return ch.toUpperCase();
}
