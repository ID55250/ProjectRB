import { useEffect, useRef } from 'react';
import { sfx } from '../lib/sound.ts';
import { useClient } from '../net/GameContext.tsx';

function format(ms: number, long: boolean) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (!long) return String(s);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Countdown ring driven by requestAnimationFrame. It never re-renders React:
 * the digits and the ring are updated through refs, which keeps every screen smooth.
 */
export function TimerRing({
  endsAt,
  total,
  size = 64,
  tick = true,
  urgentAt = 10_000,
}: {
  endsAt: number | null;
  total: number;
  size?: number;
  tick?: boolean;
  urgentAt?: number;
}) {
  const client = useClient();
  const textRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const r = 26;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    if (endsAt === null) return;
    let raf = 0;
    let lastSec = -1;
    const long = total > 99_000;
    const loop = () => {
      const left = endsAt - client.serverNow();
      const frac = Math.max(0, Math.min(1, left / total));
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(c * (1 - frac));
      const sec = Math.max(0, Math.ceil(left / 1000));
      if (sec !== lastSec) {
        lastSec = sec;
        if (textRef.current) textRef.current.textContent = format(left, long);
        const urgent = left <= urgentAt && left > 0;
        boxRef.current?.classList.toggle('urgent', urgent);
        if (tick && urgent && sec <= 5 && sec > 0) sfx.tick();
      }
      if (left > -1000) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endsAt, total, client, c, tick, urgentAt]);

  if (endsAt === null) return null;
  return (
    <div ref={boxRef} className="timer-ring" style={{ width: size, height: size }} role="timer" aria-live="off">
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <circle cx="32" cy="32" r={r} className="timer-track" />
        <circle ref={ringRef} cx="32" cy="32" r={r} className="timer-progress" strokeDasharray={c} strokeDashoffset={0} />
      </svg>
      <span ref={textRef} className="timer-text" />
    </div>
  );
}

/** Thin progress bar version (used for He is Him turns). */
export function TimerBar({ endsAt, total, urgentAt = 5000 }: { endsAt: number | null; total: number; urgentAt?: number }) {
  const client = useClient();
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (endsAt === null) return;
    let raf = 0;
    const loop = () => {
      const left = endsAt - client.serverNow();
      const frac = Math.max(0, Math.min(1, left / total));
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${frac})`;
        barRef.current.classList.toggle('urgent', left < urgentAt);
      }
      if (left > -500) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endsAt, total, client, urgentAt]);
  if (endsAt === null) return <div className="timer-bar idle" />;
  return (
    <div className="timer-bar">
      <div ref={barRef} className="timer-bar-fill" />
    </div>
  );
}

/** Plain text countdown (e.g. "Next hint in 0:42"). */
export function Countdown({ endsAt, long = false }: { endsAt: number | null; long?: boolean }) {
  const client = useClient();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (endsAt === null) return;
    const update = () => {
      if (ref.current) ref.current.textContent = format(endsAt - client.serverNow(), long);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => clearInterval(id);
  }, [endsAt, client, long]);
  return <span ref={ref} className="tabular" />;
}
