import type { CSSProperties } from 'react';

// Minimal 24×24 line icon set drawn for the game.
const PATHS: Record<string, string> = {
  ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 4.2 3.3 2.4-1.3 3.9h-4L8.7 9.6 12 7.2ZM12 3v4.2M15.3 9.6 20 8M14 13.5l2.6 3.6M10 13.5l-2.6 3.6M8.7 9.6 4 8',
  glove: 'M7 21h8l2-6V8a1.5 1.5 0 0 0-3 0v4V5a1.5 1.5 0 0 0-3 0v7V6a1.5 1.5 0 0 0-3 0v7l-1.5-2a1.5 1.5 0 0 0-2.4 1.8L7 17v4Z',
  boot: 'M3 16v3h18v-2.5c0-1-1-1.8-2-2l-6-1.5-2-5V5H6v6.5L3 16Zm4 0v3M11 16v3M15 16v3',
  card: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4M12 13v4m-4 3h8l-1-3H9l-1 3Z',
  hand: 'M9 11V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-2.4 0-4-1-5.3-3L3 13.5a1.6 1.6 0 0 1 2.5-2L8 14V8a1.5 1.5 0 0 1 3 0',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 4v5l3.5 2',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5Z',
  whistle: 'M3 12a5 5 0 1 0 9.5 2.2L21 11V7h-9.2A5 5 0 0 0 3 12Zm5 0h.01M14 7V4',
  users: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a5.5 5.5 0 0 1 3 6',
  lock: 'M6 11h12v9H6v-9Zm2 0V8a4 4 0 0 1 8 0v3',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z',
  copy: 'M9 9h10v11H9V9Zm-4 6H4V4h11v1',
  share: 'M12 15V3m0 0L8 7m4-4 4 4M5 12v8h14v-8',
  soundOn: 'M4 9h4l5-4v14l-5-4H4V9Zm12.5-.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  soundOff: 'M4 9h4l5-4v14l-5-4H4V9Zm12 1 5 5m0-5-5 5',
  globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z',
  chat: 'M4 5h16v11H9l-5 4V5Z',
  send: 'M4 12 20 4l-6 16-3-7-7-1Z',
  check: 'M5 12.5 10 17l9-10',
  x: 'M6 6l12 12M18 6 6 18',
  question: 'M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.1V15m0 3.5h.01',
  arrowRight: 'M5 12h14m-5-5 5 5-5 5',
  play: 'M7 4.5v15L19.5 12 7 4.5Z',
  exit: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 8v5m0-8.5h.01',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13ZM20 20l-4.8-4.8',
  shirt: 'M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0Z',
  stadium: 'M2 18c0-3 4.5-5 10-5s10 2 10 5M2 18v2h20v-2M5 13V7m14 6V7M4 7h2m12 0h2',
  light: 'M7 3h10l-2 6H9L7 3Zm5 6v12M8 21h8M4 12l3-1m13 1-3-1',
  net: 'M3 5h18v14H3V5Zm0 4.7h18M3 14.3h18M7.5 5v14M12 5v14M16.5 5v14',
  grass: 'M3 20h18M5 20c0-4 1-7 2-9m2 9c0-5 1-9 3-12m2 12c0-4 1-7 3-9m2 9c0-3 .5-5 1.5-6',
  flame: 'M12 21c4 0 7-2.7 7-6.5 0-4.7-4.5-6.5-4.5-11-3 2-5 4.5-5 8-1-.8-1.7-2-2-3.5C5.8 9.6 5 11.7 5 14.5 5 18.3 8 21 12 21Z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8L12 3.5Z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6a3 3 0 0 0 0 6Z',
  grid: 'M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z',
  calendar: 'M4 6h16v14H4V6Zm0 4h16M8 3v4m8-4v4',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  target: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10a5 5 0 0 0 0-10Zm0 4a1 1 0 1 0 0 2a1 1 0 0 0 0-2Z',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, style, className, strokeWidth = 1.8 }: { name: IconName; size?: number; style?: CSSProperties; className?: string; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
