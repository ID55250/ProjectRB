import { useCallback, useState } from 'react';
import { HIM_FINAL_MS, HIM_TURN_MS } from '../../shared/modes.ts';
import type { CatalogPlayer, HimRoundView } from '../../shared/types.ts';
import { TeamMark, teamName } from '../components/Crest.tsx';
import { Flag } from '../components/Flag.tsx';
import { Icon } from '../components/Icon.tsx';
import { SearchBox } from '../components/SearchBox.tsx';
import { TileFace } from '../components/TileFace.tsx';
import { TimerBar, TimerRing } from '../components/Timer.tsx';
import { Avatar, Modal, PlayerCard, PlayerRow, Standings } from '../components/ui.tsx';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { useSend, useView } from '../net/GameContext.tsx';
import { SkipButton } from './MatchScreen.tsx';

export function HimGame() {
  const view = useView();
  const send = useSend();
  const cat = useCatalog();
  const { t } = useI18n();
  const match = view.match!;
  const r = match.current as HimRoundView;
  const phase = view.phase.kind;
  const [pending, setPending] = useState<CatalogPlayer | null>(null);
  const myTurn = phase === 'play' && r.turn === view.you;
  const name = (id: string | null) => (id ? match.standings.find((s) => s.id === id)?.name ?? '' : '');
  const color = (id: string) => match.standings.find((s) => s.id === id)?.color ?? 0;
  const search = useCallback((q: string, limit: number) => cat.players.search(q, limit), [cat]);
  const myGuess = r.guesses.find((g) => g.by === view.you);

  return (
    <div className="game-grid him">
      <section className="panel stage">
        <div className="stage-head him-head">
          <div className={`turn-banner${myTurn ? ' mine' : ''}${r.final ? ' final' : ''}`} data-testid="him-turn">
            {r.reveal ? null : r.final ? (
              <>
                <Icon name="bolt" size={18} /> {t('him.final')}
              </>
            ) : myTurn ? (
              <>
                <Icon name="grid" size={18} /> {t('him.yourTurn')}
              </>
            ) : r.turn ? (
              <>
                <Avatar name={name(r.turn)} color={color(r.turn)} size={22} /> {t('him.theirTurn', { name: name(r.turn) })}
              </>
            ) : null}
          </div>
          {!r.reveal && (
            <div className="value-meter" aria-label={`${t('him.value')} ${r.value} ${t('him.pts')}`}>
              <span className="eyebrow">{t('him.value')}</span>
              <span key={r.value} className="value-num">{r.value}</span>
              <span className="eyebrow">{t('him.pts')}</span>
            </div>
          )}
          {r.final && phase === 'play' && <TimerRing endsAt={view.phase.endsAt} total={HIM_FINAL_MS} size={60} />}
        </div>
        {!r.reveal && !r.final && <TimerBar endsAt={r.turnEndsAt} total={HIM_TURN_MS} />}

        <div className={`board${myTurn ? ' can-open' : ''}${r.reveal ? ' revealed' : ''}`} data-testid="him-board">
          <BoardScene />
          {r.tiles.map((tile, i) => {
            const open = tile !== null;
            return (
              <button
                key={i}
                type="button"
                className={`tile${open ? ' open' : ''}`}
                disabled={open || !myTurn}
                onClick={() => send({ t: 'him.open', index: i })}
                aria-label={open ? `Tile ${i + 1}: ${tile.kind}` : `Open tile ${i + 1}`}
                data-index={i}
              >
                <span className="tile-inner">
                  <span className="tile-back">
                    <span className="tile-back-mark" />
                  </span>
                  <span className="tile-front">{open && <TileFace tile={tile} />}</span>
                </span>
              </button>
            );
          })}
          {r.reveal && <MomentReveal r={r} />}
        </div>

        {r.canGuess && (
          <div className="guess-bar">
            <SearchBox
              search={search}
              render={(p) => <PlayerRow player={p} />}
              onSelect={(p) => setPending(p)}
              placeholder={t('him.search')}
              testId="him-search"
            />
          </div>
        )}
        {phase === 'play' && myGuess && !myGuess.correct && (
          <div className="guess-result bad" role="status">
            <Icon name="x" size={20} strokeWidth={3} />
            <span>
              {t('who.youGuessed', { name: myGuess.playerName })} · {t('him.used')}
            </span>
          </div>
        )}
        {r.reveal && <SkipButton />}
      </section>

      <aside className="side">
        <section className="panel">
          <Standings standings={match.standings} you={view.you} highlightDelta={!!r.reveal} />
        </section>
        {r.guesses.length > 0 && (
          <section className="panel feed">
            <h3 className="eyebrow">{t('who.feed')}</h3>
            <ul>
              {r.guesses.map((g) => (
                <li key={`${g.by}-${g.at}`} className={g.correct ? 'good' : 'bad'}>
                  <Avatar name={name(g.by)} color={color(g.by)} size={22} />
                  <span className="feed-name">{name(g.by)}</span>
                  <span className="feed-guess">{g.playerName}</span>
                  <span className="feed-res">{g.correct ? `+${g.points}` : '✗'}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        title={t('who.guessTitle')}
        actions={
          <>
            <button className="btn ghost" onClick={() => setPending(null)}>
              {t('common.cancel')}
            </button>
            <button
              className="btn primary"
              data-testid="confirm-guess"
              onClick={() => {
                if (pending) send({ t: 'him.guess', player: pending.id });
                setPending(null);
              }}
            >
              {t('him.guess')}
            </button>
          </>
        }
      >
        {pending && (
          <div className="confirm-guess">
            <PlayerCard player={pending} />
            <p>{t('him.confirm', { name: pending.name, pts: r.value })}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Neutral floodlit stadium behind the tiles (identical for every moment so it leaks nothing). */
function BoardScene() {
  return (
    <svg className="board-scene" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070d" />
          <stop offset="0.55" stopColor="#14213d" />
          <stop offset="1" stopColor="#0b3d2a" />
        </linearGradient>
        <radialGradient id="glowL" cx="0.12" cy="0.05" r="0.6">
          <stop offset="0" stopColor="#fff6d0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff6d0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="glowR" cx="0.88" cy="0.05" r="0.6">
          <stop offset="0" stopColor="#d0f0ff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#d0f0ff" stopOpacity="0" />
        </radialGradient>
        <pattern id="crowd" width="10" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="3" r="1.6" fill="#ffffff" opacity="0.18" />
          <circle cx="7.5" cy="6" r="1.4" fill="#c8ff2e" opacity="0.12" />
        </pattern>
        <pattern id="stripes" width="40" height="400" patternUnits="userSpaceOnUse">
          <rect width="20" height="400" fill="#1d7a45" />
          <rect x="20" width="20" height="400" fill="#239152" />
        </pattern>
      </defs>
      <rect width="400" height="400" fill="url(#sky)" />
      <path d="M0 150 Q200 95 400 150 L400 250 L0 250 Z" fill="#0d1526" />
      <path d="M0 150 Q200 95 400 150 L400 250 L0 250 Z" fill="url(#crowd)" />
      <path d="M0 250 L400 250 L400 400 L0 400 Z" fill="url(#stripes)" opacity="0.9" />
      <path d="M40 400 L130 250 M360 400 L270 250 M0 330 L400 330" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2" fill="none" />
      <ellipse cx="200" cy="325" rx="60" ry="16" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2" />
      <rect width="400" height="400" fill="url(#glowL)" />
      <rect width="400" height="400" fill="url(#glowR)" />
    </svg>
  );
}

function MomentReveal({ r }: { r: HimRoundView }) {
  const view = useView();
  const cat = useCatalog();
  const { t } = useI18n();
  const reveal = r.reveal!;
  const m = reveal.moment;
  const comp = cat.comp(m.comp);
  const winner = reveal.winner ? view.match!.standings.find((s) => s.id === reveal.winner) : null;
  const winningGuess = r.guesses.find((g) => g.correct);
  const date = new Date(m.date + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="moment-reveal" data-testid="him-reveal">
      <div className={`mr-banner ${winner ? 'good' : 'none'}`}>
        {winner ? (
          <>
            <Icon name="trophy" size={18} /> {t('him.winner', { name: winner.name })} · +{winningGuess?.points}
          </>
        ) : (
          <>
            <Icon name="x" size={18} /> {t('him.noWinner')}
          </>
        )}
      </div>
      <div className="mr-player">
        <Flag code={reveal.player.nat} size={20} title={cat.nation(reveal.player.nat)} />
        <h2>{reveal.player.name}</h2>
      </div>
      <p className="mr-title">{m.title}</p>
      <div className="mr-match">
        <span className="mr-side">
          <TeamMark teamRef={m.team} size={34} />
          <small>{teamName(cat, m.team)}</small>
        </span>
        <span className="mr-score">
          {m.score[0]}–{m.score[1]}
          {m.scoreNote && <small>{m.scoreNote}</small>}
        </span>
        <span className="mr-side">
          <TeamMark teamRef={m.opp} size={34} />
          <small>{teamName(cat, m.opp)}</small>
        </span>
      </div>
      <div className="mr-meta">
        {comp && (
          <span className="tf-comp" style={{ background: comp.colors[0], color: comp.colors[1] }}>
            {comp.short}
          </span>
        )}
        <span>{m.stage}</span>
        <span>· {date}</span>
        {m.venue && <span>· {m.venue}</span>}
      </div>
    </div>
  );
}
