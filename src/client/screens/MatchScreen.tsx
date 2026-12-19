import { MODE_CONFIG } from '../../shared/modes.ts';
import type { WhoRoundView } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { ModeArt } from '../components/ModeArt.tsx';
import { TimerBar } from '../components/Timer.tsx';
import { useI18n } from '../lib/i18n.ts';
import { useSend, useView } from '../net/GameContext.tsx';
import { ClubGame } from './ClubGame.tsx';
import { HimGame } from './HimGame.tsx';
import { WhoGame, CategoryBadge } from './WhoGame.tsx';

export function MatchScreen() {
  const view = useView();
  const { t } = useI18n();
  const match = view.match!;
  const phase = view.phase.kind;
  const r = match.current;
  return (
    <main className={`match mode-${match.mode}`}>
      <div className="match-top">
        <span className="round-chip" data-testid="round-label">
          <ModeArt mode={match.mode} />
          <span>
            <b>{t(`mode.${match.mode}`)}</b>
            <small>{match.round === match.total && match.total > 1 ? t('round.final') : t('round.label', { n: match.round, total: match.total })}</small>
          </span>
        </span>
      </div>
      {phase === 'intro' && <Intro />}
      {phase !== 'intro' && r?.kind === 'club' && <ClubGame />}
      {phase !== 'intro' && r?.kind === 'who' && <WhoGame />}
      {phase !== 'intro' && r?.kind === 'him' && <HimGame />}
    </main>
  );
}

function Intro() {
  const view = useView();
  const { t } = useI18n();
  const match = view.match!;
  const r = match.current;
  return (
    <div className="intro" role="status">
      <div className="intro-round">
        <span className="eyebrow">{match.round === match.total && match.total > 1 ? t('round.final') : t('round.label', { n: match.round, total: match.total })}</span>
        <span className="intro-num">{match.round}</span>
      </div>
      {r?.kind === 'who' && (
        <div className="intro-cat">
          <span className="eyebrow">{t('who.category')}</span>
          <CategoryBadge category={(r as WhoRoundView).category} big />
        </div>
      )}
      {r?.kind !== 'who' && <div className="intro-mode">{t(`mode.${match.mode}.tag`)}</div>}
      <div className="intro-bar">
        <TimerBar endsAt={view.phase.endsAt} total={MODE_CONFIG[match.mode].introMs} urgentAt={0} />
      </div>
    </div>
  );
}

/** "Next" button shown under every reveal; the round advances when everybody pressed it. */
export function SkipButton() {
  const view = useView();
  const send = useSend();
  const { t } = useI18n();
  const pressed = view.phase.skip.includes(view.you);
  const total = MODE_CONFIG[view.match!.mode].revealMs;
  return (
    <div className="skip-row">
      <TimerBar endsAt={view.phase.endsAt} total={total} urgentAt={0} />
      <button className={`btn ${pressed ? 'ghost' : 'primary'}`} disabled={pressed} onClick={() => send({ t: 'skip' })} data-testid="next">
        {pressed ? t('round.waitingSkip') : t('round.skip')}
        {!pressed && <Icon name="arrowRight" size={18} />}
      </button>
    </div>
  );
}
