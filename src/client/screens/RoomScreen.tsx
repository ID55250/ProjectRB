import { useCallback, useEffect, useRef, useState } from 'react';
import { cleanName } from '../../shared/protocol.ts';
import type { GameEvent } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { useI18n } from '../lib/i18n.ts';
import { prefs, sessionToken } from '../lib/prefs.ts';
import { sfx } from '../lib/sound.ts';
import { GameClient } from '../net/client.ts';
import { GameContext, useGameEvents, useSnapshot } from '../net/GameContext.tsx';
import { ProfileFields } from './Home.tsx';
import { Lobby } from './Lobby.tsx';
import { MatchScreen } from './MatchScreen.tsx';
import { Results } from './Results.tsx';

export function RoomScreen({ code, onExit }: { code: string; onExit: () => void }) {
  const [ready, setReady] = useState(() => !!cleanName(prefs.name));
  if (!ready) return <NameGate code={code} onDone={() => setReady(true)} onExit={onExit} />;
  return <Connected code={code} onExit={onExit} />;
}

function NameGate({ code, onDone, onExit }: { code: string; onDone: () => void; onExit: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(prefs.name);
  const [color, setColor] = useState(prefs.color);
  const [error, setError] = useState('');
  return (
    <main className="narrow">
      <section className="panel">
        <h2 className="section-title">
          {t('lobby.room')} <span className="code-chip">{code}</span>
        </h2>
        <ProfileFields name={name} setName={setName} color={color} setColor={setColor} />
        {error && <p className="form-error">{error}</p>}
        <div className="row gap">
          <button className="btn ghost" onClick={onExit}>
            {t('end.back')}
          </button>
          <button
            className="btn primary grow"
            data-testid="gate-join"
            onClick={() => {
              const clean = cleanName(name);
              if (!clean) return setError(t('home.needName'));
              prefs.name = clean;
              prefs.color = color;
              onDone();
            }}
          >
            {t('home.join')}
          </button>
        </div>
      </section>
    </main>
  );
}

function Connected({ code, onExit }: { code: string; onExit: () => void }) {
  const [client, setClient] = useState<GameClient | null>(null);
  useEffect(() => {
    const c = new GameClient(code, () => ({ token: sessionToken(), name: prefs.name, color: prefs.color }));
    setClient(c);
    return () => c.close();
  }, [code]);
  if (!client) return <Connecting />;
  return (
    <GameContext.Provider value={client}>
      <RoomBody onExit={onExit} />
    </GameContext.Provider>
  );
}

function Connecting() {
  const { t } = useI18n();
  return (
    <div className="splash">
      <div className="spinner" />
      <p>{t('conn.connecting')}</p>
    </div>
  );
}

interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
}

function RoomBody({ onExit }: { onExit: () => void }) {
  const snap = useSnapshot();
  const { t } = useI18n();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const viewRef = useRef(snap.view);
  viewRef.current = snap.view;

  const toast = useCallback((text: string, tone: Toast['tone']) => {
    const id = ++seq.current;
    setToasts((ts) => [...ts.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 2800);
  }, []);

  useGameEvents(
    (e: GameEvent) => {
      const view = viewRef.current;
      const me = view?.you;
      const nameOf = (id: string) => view?.members.find((m) => m.id === id)?.name ?? '';
      switch (e.type) {
        case 'join':
          if (e.id !== me) sfx.join();
          break;
        case 'leave':
        case 'kick':
          sfx.pop();
          break;
        case 'round':
          sfx.select();
          break;
        case 'play':
          sfx.whistle();
          break;
        case 'reveal':
          sfx.reveal();
          break;
        case 'results':
          sfx.win();
          break;
        case 'lock':
          if (e.id === me) sfx.lock();
          else sfx.pop();
          break;
        case 'tile':
          sfx.flip();
          break;
        case 'turn':
          if (e.id === me) sfx.select();
          break;
        case 'guess': {
          if (e.correct) sfx.correct();
          else sfx.wrong();
          const who = e.by === me ? t('lobby.you') : nameOf(e.by);
          toast(`${who}: ${e.playerName} ${e.correct ? '✓' : '✗'}`, e.correct ? 'good' : 'bad');
          break;
        }
        case 'overtime':
          sfx.urgent();
          toast(t('who.overtime'), 'info');
          break;
        case 'hint':
          sfx.pop();
          break;
        case 'chat':
          if (e.by !== me) sfx.pop();
          break;
        case 'host':
          toast(`${e.name} · ${t('lobby.host')}`, 'info');
          break;
      }
    },
    [toast, t],
  );

  useEffect(() => {
    if (snap.ended?.reason === 'left') onExit();
  }, [snap.ended, onExit]);

  if (snap.ended && snap.ended.reason !== 'left') {
    return (
      <main className="narrow">
        <section className="panel center">
          <Icon name="info" size={40} />
          <h2>{t(`end.${snap.ended.reason}`)}</h2>
          {snap.ended.message && snap.ended.reason === 'rejected' && <p className="muted">{snap.ended.message}</p>}
          <button className="btn primary" onClick={() => (snap.ended?.reason === 'version' ? location.reload() : onExit())}>
            {snap.ended.reason === 'version' ? 'Refresh' : t('end.back')}
          </button>
        </section>
      </main>
    );
  }
  if (!snap.view) return <Connecting />;

  const phase = snap.view.phase.kind;
  return (
    <>
      {snap.status !== 'open' && (
        <div className="conn-banner" role="status">
          <span className="spinner small" /> {t('conn.reconnecting')}
        </div>
      )}
      {phase === 'lobby' || phase === 'countdown' ? <Lobby /> : phase === 'results' ? <Results /> : <MatchScreen />}
      <div className="toasts" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`toast ${x.tone}`}>
            {x.text}
          </div>
        ))}
      </div>
    </>
  );
}
