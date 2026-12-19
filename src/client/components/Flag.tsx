import { memo } from 'react';
import { FLAG_URLS } from '../lib/flags.ts';

/** Country flag from the flag-icons SVG set (renders on every OS, unlike emoji flags). */
export const Flag = memo(function Flag({ code, size = 24, title }: { code: string; size?: number; title?: string }) {
  const src = FLAG_URLS[code];
  const w = Math.round(size * (4 / 3));
  if (!src) {
    return (
      <span className="flag flag-missing" style={{ width: w, height: size }} title={title}>
        {code.toUpperCase()}
      </span>
    );
  }
  return <img className="flag" src={src} width={w} height={size} alt={title ?? code} title={title} loading="lazy" decoding="async" draggable={false} />;
});
