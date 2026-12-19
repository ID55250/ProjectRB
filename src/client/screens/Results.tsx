import { useEffect, useRef, useState } from 'react';
import { Confetti } from '../components/Confetti.tsx';
import { Icon } from '../components/Icon.tsx';
import { Jersey, initialOf } from '../components/Jersey.tsx';
import { Countdown } from '../components/Timer.tsx';
import { useI18n } from '../lib/i18n.ts';
import { useSend, useView } from '../net/GameContext.tsx';

function useCountUp(target: number, ms = 1100) {
  const [n, setN] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(target);
      return;
    }
    let raf = 0;
    start.current = null;
    const step = (t: number) => {
      start.current ??= t;
      const p = Math.min(1, (t - start.current) / ms);
      setN(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

function Score({ value }: { value: number }) {
  return <span className="tabular">{useCountUp(value)}</span>;
}

export function Results() {
  const view = useView();
  const send = useSend();
  const { t } = useI18n();
  const match = view.match!;
  const s = match.standings;
  const top = s[0];
  const draw = s.length > 1 && s[1].score === top.score && s[1].correct === top.correct && s[1].time === top.time;
  const podium = [s[1], s[0], s[2]].filter(Boolean);

  return (
    <main className="results">
      <Confetti run={view.code + match.round} />
      <section className="results-head">
        <span className="eyebrow">{t('results.title')} · {t(`mode.${match.mode}`)}</span>
        <h1 className="results-title" data-testid="results-title">
          {draw ? t('results.draw') : t('results.winner', { name: top?.name ?? '' })}
        </h1>
      </section>

      <section className="podium" aria-label="Podium">
        {podium.map((p) => {
          const place = s.indexOf(p) + 1;
          return (
            <div key={p.id} className={`podium-col place-${place}${p.id === view.you ? ' me' : ''}`}>
              {place === 1 && <Icon name="crown" size={28} className="podium-crown" />}
              <Jersey color={p.color} label={initialOf(p.name)} size={place === 1 ? 84 : 64} />
              <span className="podium-name">{p.name}</span>
              <span className="podium-score">
                <Score value={p.score} /> <small>{t('results.pts')}</small>
              </span>
              <div className="podium-block">
                <span>{place}</span>
              </div>
            </div>
          );
        })}
      </section>

      <section className="panel results-table">
        <ol>
          {s.map((p, i) => (
            <li key={p.id} className={`${p.id === view.you ? 'me' : ''}${p.left ? ' left' : ''}`}>
              <span className="rt-rank">{i + 1}</span>
              <Jersey color={p.color} label={initialOf(p.name)} size={30} />
              <span className="rt-name">{p.name}</span>
              <span className="rt-stat">
                {p.correct} {t('results.correct')}
              </span>
              <span className="rt-score tabular">{p.score}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="row gap center results-actions">
        <button className="btn ghost" onClick={() => send({ t: 'leave' })}>
          <Icon name="exit" size={18} />
          {t('results.home')}
        </button>
        <button className="btn primary xl" onClick={() => send({ t: 'lobby' })} data-testid="play-again">
          <Icon name="play" />
          {t('results.again')}
        </button>
      </div>
      <p className="muted small center">
        {t('results.backIn')} <Countdown endsAt={view.phase.endsAt} long />
      </p>
    </main>
  );
}
