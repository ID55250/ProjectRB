import { useCallback, useEffect, useState } from 'react';
import { MODE_CONFIG } from '../../shared/modes.ts';
import type { ClubRoundView } from '../../shared/types.ts';
import { ClubBadge } from '../components/Crest.tsx';
import { Flag } from '../components/Flag.tsx';
import { Icon } from '../components/Icon.tsx';
import { SearchBox } from '../components/SearchBox.tsx';
import { TimerRing } from '../components/Timer.tsx';
import { Avatar, ClubRow, Standings } from '../components/ui.tsx';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { sfx } from '../lib/sound.ts';
import { useSend, useView } from '../net/GameContext.tsx';
import { SkipButton } from './MatchScreen.tsx';

export function ClubGame() {
  const view = useView();
  const send = useSend();
  const cat = useCatalog();
  const { t } = useI18n();
  const match = view.match!;
  const r = match.current as ClubRoundView;
  const phase = view.phase.kind;
  const [picks, setPicks] = useState<string[]>(r.myPicks);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const target = r.target;
  const latest = cat.club(target.club);
  const isPlayer = match.standings.some((s) => s.id === view.you && !s.left);

  useEffect(() => {
    setPicks(r.myPicks);
    setConfirmEmpty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id]);

  const update = (next: string[]) => {
    setPicks(next);
    setConfirmEmpty(false);
    send({ t: 'club.pick', clubs: next });
  };

  const search = useCallback(
    (q: string, limit: number) => cat.clubs.search(q, limit, new Set([...picks, target.club])),
    [cat, picks, target.club],
  );

  const lock = () => {
    if (picks.length === 0 && !confirmEmpty) {
      setConfirmEmpty(true);
      return;
    }
    send({ t: 'club.lock', clubs: picks });
  };

  const locked = r.myLocked || !isPlayer;
  const active = match.standings.filter((s) => !s.left);

  return (
    <div className="game-grid">
      <section className="panel stage">
        <div className="stage-head">
          <div className="hero-player">
            <div className="hero-player-meta">
              <Flag code={target.nat} size={20} title={cat.nation(target.nat)} />
              <span>{cat.nation(target.nat)}</span>
              <span className="dot" />
              <span className="pos-chip">{t(`pos.${target.pos}` as never)}</span>
            </div>
            <h2 className="hero-player-name" data-testid="club-target">
              {target.name}
            </h2>
            {latest && (
              <div className="hero-player-club">
                <ClubBadge club={latest} size={34} />
                <span>
                  <small>{t('club.latest')}</small>
                  <b>{latest.name}</b>
                </span>
              </div>
            )}
          </div>
          {phase === 'play' && <TimerRing endsAt={view.phase.endsAt} total={MODE_CONFIG.club.playMs} size={72} />}
        </div>

        {!r.reveal ? (
          <div className="club-play">
            <p className="prompt">{t('club.find', { n: r.maxPicks })}</p>
            <div className="pick-slots" data-synced-picks={r.myPicks.length}>
              {Array.from({ length: r.maxPicks }, (_, i) => {
                const id = picks[i];
                const club = id ? cat.club(id) : undefined;
                return (
                  <div key={i} className={`pick-slot${club ? ' filled' : ''}`}>
                    {club ? (
                      <>
                        <ClubBadge club={club} size={44} />
                        <span className="pick-name">{club.name}</span>
                        {!locked && (
                          <button className="pick-remove" onClick={() => update(picks.filter((p) => p !== id))} aria-label={`Remove ${club.name}`}>
                            <Icon name="x" size={14} />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="pick-empty">{i + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
            {!locked ? (
              <>
                <SearchBox
                  search={search}
                  render={(c) => <ClubRow club={c} />}
                  onSelect={(c) => {
                    if (picks.length >= r.maxPicks) return;
                    sfx.select();
                    update([...picks, c.id]);
                  }}
                  placeholder={t('club.search')}
                  disabled={picks.length >= r.maxPicks}
                  autoFocus
                  testId="club-search"
                />
                <button className={`btn xl block ${confirmEmpty ? 'danger' : 'primary'}`} onClick={lock} data-testid="club-lock">
                  <Icon name="lock" />
                  {confirmEmpty ? t('club.confirmEmpty') : t('club.lock')}
                </button>
              </>
            ) : (
              <div className="locked-note">
                <Icon name="lock" />
                <span>{t('club.locked')}</span>
                <span className="muted">· {t('club.lockedCount', { n: r.locked.length, total: active.length })}</span>
              </div>
            )}
          </div>
        ) : (
          <ClubReveal r={r} />
        )}
      </section>

      <aside className="side">
        <section className="panel">
          <Standings standings={match.standings} you={view.you} highlightDelta={!!r.reveal} />
          {!r.reveal && (
            <div className="lock-status">
              {active.map((s) => (
                <span key={s.id} className={`lock-dot${r.locked.includes(s.id) ? ' on' : ''}`} title={s.name}>
                  <Avatar name={s.name} color={s.color} size={22} />
                  {r.locked.includes(s.id) && <Icon name="lock" size={12} />}
                </span>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}

function ClubReveal({ r }: { r: ClubRoundView }) {
  const view = useView();
  const cat = useCatalog();
  const { t } = useI18n();
  const match = view.match!;
  const reveal = r.reveal!;
  const picked = new Set(Object.values(reveal.picks).flatMap((p) => p.clubs));
  const career = reveal.career;
  return (
    <div className="club-reveal">
      <h3 className="eyebrow">{t('club.career')}</h3>
      <ol className="career" data-testid="career">
        {career.map((id, i) => {
          const club = cat.club(id);
          if (!club) return null;
          const isLatest = i === career.length - 1;
          return (
            <li key={`${id}-${i}`} className={`career-step${isLatest ? ' latest' : ''}${picked.has(id) && !isLatest ? ' hit' : ''}`} style={{ animationDelay: `${i * 90}ms` }}>
              <ClubBadge club={club} size={46} />
              <span>{club.name}</span>
            </li>
          );
        })}
      </ol>
      <ul className="reveal-picks">
        {match.standings
          .filter((s) => reveal.picks[s.id])
          .map((s) => {
            const p = reveal.picks[s.id];
            return (
              <li key={s.id} className={s.id === view.you ? 'me' : ''}>
                <Avatar name={s.name} color={s.color} size={30} />
                <span className="rp-name">{s.name}</span>
                <span className="rp-chips">
                  {p.clubs.length === 0 && <span className="muted small">{t('club.noPicks')}</span>}
                  {p.clubs.map((c) => {
                    const club = cat.club(c);
                    const ok = p.correct.includes(c);
                    return club ? (
                      <span key={c} className={`rp-chip ${ok ? 'good' : 'bad'}`} title={club.name}>
                        <ClubBadge club={club} size={22} />
                        <Icon name={ok ? 'check' : 'x'} size={13} strokeWidth={3} />
                      </span>
                    ) : null;
                  })}
                </span>
                <span className="rp-points">+{p.points}</span>
              </li>
            );
          })}
      </ul>
      <SkipButton />
    </div>
  );
}
