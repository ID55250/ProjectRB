import type { ModeId } from '../../shared/types.ts';
import { Jersey } from './Jersey.tsx';

/** Small illustrations for the three modes (pure CSS/SVG, no images). */
export function ModeArt({ mode }: { mode: ModeId }) {
  if (mode === 'club') {
    return (
      <span className="mode-art art-club" aria-hidden="true">
        {['#ef3340', '#6cabdd', '#fde100'].map((c, i) => (
          <span key={c} className="art-crest" style={{ background: c, animationDelay: `${i * 0.15}s` }} />
        ))}
        <span className="art-arrow">›</span>
      </span>
    );
  }
  if (mode === 'who') {
    return (
      <span className="mode-art art-who" aria-hidden="true">
        <span className="art-card">
          <Jersey hex="#3a86ff" label="10" size={34} />
        </span>
        <span className="art-card art-q">?</span>
        <span className="art-card">
          <Jersey hex="#e63946" label="7" size={34} />
        </span>
      </span>
    );
  }
  const lit = new Set([1, 6, 9, 12, 15]);
  return (
    <span className="mode-art art-him" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <span key={i} className={lit.has(i) ? 'lit' : ''} style={{ animationDelay: `${(i % 5) * 0.2}s` }} />
      ))}
    </span>
  );
}
