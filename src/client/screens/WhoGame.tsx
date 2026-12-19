import { useCallback, useState } from 'react';
import { MODE_CONFIG, WHO_FINAL_CALL_MS } from '../../shared/modes.ts';
import type { CatalogPlayer, WhoCategory, WhoRoundView } from '../../shared/types.ts';
import { Chat } from '../components/Chat.tsx';
import { ClubBadge } from '../components/Crest.tsx';
import { Flag } from '../components/Flag.tsx';
import { Icon, type IconName } from '../components/Icon.tsx';
import { SearchBox } from '../components/SearchBox.tsx';
import { Countdown, TimerRing } from '../components/Timer.tsx';
import { Avatar, Modal, PlayerCard, PlayerRow, Standings } from '../components/ui.tsx';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { useSend, useView } from '../net/GameContext.tsx';
import { SkipButton } from './MatchScreen.tsx';

const CAT_ICON: Record<string, IconName> = {
  PL: 'trophy',
  LL: 'trophy',
  BL: 'trophy',
  CL: 'star',
  WC: 'globe',
  EU: 'star',
  club: 'shirt',
  manager: 'whistle',
  icon: 'crown',
};

export function CategoryBadge({ category, big = false }: { category: WhoCategory; big?: boolean }) {
  const cat = useCatalog();
  const club = category.type === 'club' && category.ref ? cat.club(category.ref) : undefined;
  return (
    <span className={`cat-badge${big ? ' big' : ''}`} data-testid="who-category">
      {club ? <ClubBadge club={club} size={big ? 40 : 26} /> : <Icon name={CAT_ICON[category.type] ?? 'star'} size={big ? 30 : 20} />}
      <span>{category.label}</span>
    </span>
  );
}

export function WhoGame() {
  const view = useView();
  const send = useSend();
  const cat = useCatalog();
  const { t } = useI18n();
  const match = view.match!;
  const r = match.current as WhoRoundView;
  const phase = view.phase.kind;
  const [pending, setPending] = useState<CatalogPlayer | null>(null);
  const mine = r.cards.find((c) => c.memberId === view.you);
  const myGuess = r.guesses.find((g) => g.by === view.you);
  const canGuess = phase === 'play' && !!mine && !myGuess;
  const search = useCallback((q: string, limit: number) => cat.players.search(q, limit), [cat]);
  const name = (id: string) => match.standings.find((s) => s.id === id)?.name ?? '';
  const color = (id: string) => match.standings.find((s) => s.id === id)?.color ?? 0;

  return (
    <div className="game-grid who">
      <section className="panel stage">
        <div className="stage-head">
          <div>
            <div className="eyebrow">{t('who.category')}</div>
            <CategoryBadge category={r.category} />
          </div>
          {phase === 'play' && (
            <div className={`who-timer${r.overtime ? ' overtime' : ''}`}>
              {r.overtime && <span className="pill red">{t('who.overtime')}</span>}
              <TimerRing endsAt={view.phase.endsAt} total={r.overtime ? WHO_FINAL_CALL_MS : MODE_CONFIG.who.playMs} size={72} urgentAt={30_000} />
            </div>
          )}
        </div>

        <div className="who-cards" data-testid="who-cards">
          {r.cards.map((c) => {
            const isMe = c.memberId === view.you;
            const revealedPlayer = r.reveal?.cards.find((x) => x.memberId === c.memberId)?.player;
            const player = revealedPlayer ?? c.player;
            return (
              <div key={c.memberId} className={`who-card${isMe ? ' me' : ''}${c.guessed ? (c.correct ? ' good' : ' bad') : ''}`}>
                <div className="who-card-owner">
                  <Avatar name={name(c.memberId)} color={color(c.memberId)} size={26} />
                  <span>{isMe ? t('who.you') : name(c.memberId)}</span>
                  {c.guessed && <Icon name={c.correct ? 'check' : 'x'} size={16} strokeWidth={3} className={c.correct ? 'good-ico' : 'bad-ico'} />}
                </div>
                {player ? (
                  <div className="flip-in">
                    <PlayerCard player={player} compact />
                  </div>
                ) : (
                  <MysteryCard hints={c.hints} nextHintAt={r.nextHintAt} />
                )}
              </div>
            );
          })}
        </div>

        {canGuess && (
          <div className="guess-bar">
            <div className="guess-title">
              <Icon name="target" size={18} />
              {t('who.guessTitle')}
            </div>
            <SearchBox
              search={search}
              render={(p) => <PlayerRow player={p} />}
              onSelect={(p) => setPending(p)}
              placeholder={t('who.search')}
              testId="who-search"
            />
            <p className="tip">
              <Icon name="chat" size={14} /> {t('who.askTip')}
            </p>
          </div>
        )}
        {phase === 'play' && myGuess && (
          <div className={`guess-result ${myGuess.correct ? 'good' : 'bad'}`} role="status">
            <Icon name={myGuess.correct ? 'check' : 'x'} size={22} strokeWidth={3} />
            <span>
              <b>{myGuess.correct ? t('who.correct') : t('who.wrong')}</b> · {t('who.youGuessed', { name: myGuess.playerName })}
              {myGuess.points > 0 && <> · +{myGuess.points}</>}
            </span>
            <span className="muted small">{t('who.waiting')}</span>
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
        <Chat askMode className="panel" />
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
                if (pending) send({ t: 'who.guess', player: pending.id });
                setPending(null);
              }}
            >
              {t('who.guess')}
            </button>
          </>
        }
      >
        {pending && (
          <div className="confirm-guess">
            <PlayerCard player={pending} />
            <p>{t('who.confirm', { name: pending.name })}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

function MysteryCard({ hints, nextHintAt }: { hints?: { pos?: string; nat?: string; initials?: string }; nextHintAt: number | null }) {
  const { t } = useI18n();
  const cat = useCatalog();
  const has = hints && (hints.pos || hints.nat || hints.initials);
  return (
    <div className="mystery">
      <span className="mystery-q">?</span>
      <span className="mystery-label">{t('who.mystery')}</span>
      {has && (
        <div className="mystery-hints">
          {hints?.nat && (
            <span className="hint">
              <Flag code={hints.nat} size={14} /> {cat.nation(hints.nat)}
            </span>
          )}
          {hints?.pos && <span className="hint">{t(`pos.${hints.pos}` as never)}</span>}
          {hints?.initials && <span className="hint mono">{hints.initials}</span>}
        </div>
      )}
      {nextHintAt !== null && (
        <span className="mystery-next">
          <Icon name="clock" size={12} /> {t('who.nextHint')} <Countdown endsAt={nextHintAt} long />
        </span>
      )}
    </div>
  );
}
