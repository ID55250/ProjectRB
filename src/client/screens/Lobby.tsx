import { useEffect, useRef, useState } from 'react';
import { MODE_CONFIG } from '../../shared/modes.ts';
import type { MatchLength, ModeId } from '../../shared/types.ts';
import { Chat } from '../components/Chat.tsx';
import { Icon } from '../components/Icon.tsx';
import { ModeArt } from '../components/ModeArt.tsx';
import { Avatar, Modal } from '../components/ui.tsx';
import { useI18n } from '../lib/i18n.ts';
import { prefs } from '../lib/prefs.ts';
import { sfx } from '../lib/sound.ts';
import { useClient, useSend, useView } from '../net/GameContext.tsx';
import { ProfileFields } from './Home.tsx';

const MODES: ModeId[] = ['club', 'who', 'him'];
const LENGTHS: MatchLength[] = ['short', 'standard', 'long'];

export function Lobby() {
  const view = useView();
  const send = useSend();
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const me = view.members.find((m) => m.id === view.you)!;
  const isHost = view.hostId === view.you;
  const cfg = MODE_CONFIG[view.settings.mode];
  const n = view.members.length;
  const missing = Math.max(0, cfg.minPlayers - n);
  const link = `${location.origin}/room/${view.code}`;

  let status: string;
  if (missing > 0) status = t('lobby.waitingFor', { n: missing });
  else if (n > cfg.maxPlayers) status = t('lobby.tooMany', { max: cfg.maxPlayers });
  else if (view.members.every((m) => m.ready)) status = t('lobby.allReady');
  else status = t('lobby.waitReady');

  const copy = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'RB10 Ball Knowledge Test', text: `${t('lobby.room')} ${view.code}`, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setCopied(true);
      sfx.pop();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* cancelled */
    }
  };

  const slots = Math.max(cfg.minPlayers, Math.min(cfg.maxPlayers, n + 1)) - n;

  return (
    <main className="room-layout">
      <div className="room-main">
        <section className="panel lobby-head">
          <div className="room-code">
            <span className="eyebrow">{t('lobby.room')}</span>
            <span className="room-code-digits" data-testid="room-code">
              {view.code.slice(0, 3)}
              <span className="gap" />
              {view.code.slice(3)}
            </span>
            <button className="btn secondary small" onClick={copy}>
              <Icon name={copied ? 'check' : 'share'} size={16} />
              {copied ? t('lobby.copied') : t('lobby.copy')}
            </button>
          </div>
          <div className="lobby-mode">
            <ModeArt mode={view.settings.mode} />
            <div>
              <div className="eyebrow">{t('lobby.mode')}</div>
              <div className="lobby-mode-name">{t(`mode.${view.settings.mode}`)}</div>
              <div className="muted small">
                {t(`len.${view.settings.length}`)} · {t('len.rounds', { n: cfg.rounds[view.settings.length] })}
              </div>
            </div>
          </div>
          {isHost && (
            <div className="host-controls">
              <div className="segmented compact" role="radiogroup" aria-label={t('lobby.mode')}>
                {MODES.map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={view.settings.mode === m}
                    className={view.settings.mode === m ? 'on' : ''}
                    disabled={n > MODE_CONFIG[m].maxPlayers}
                    onClick={() => send({ t: 'settings', mode: m })}
                  >
                    {t(`mode.${m}`)}
                  </button>
                ))}
              </div>
              <div className="segmented compact" role="radiogroup" aria-label={t('lobby.length')}>
                {LENGTHS.map((l) => (
                  <button key={l} role="radio" aria-checked={view.settings.length === l} className={view.settings.length === l ? 'on' : ''} onClick={() => send({ t: 'settings', length: l })}>
                    {t(`len.${l}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <ul className="lobby-players" data-testid="lobby-players">
            {view.members.map((m) => (
              <li key={m.id} className={`lobby-player${m.ready ? ' ready' : ''}${m.connected ? '' : ' offline'}${m.isYou ? ' me' : ''}`}>
                <Avatar name={m.name} color={m.color} size={52} dim={!m.connected} />
                <div className="lp-info">
                  <span className="lp-name">
                    {m.name}
                    {m.isHost && <Icon name="crown" size={14} className="crown" />}
                  </span>
                  <span className="lp-sub">{!m.connected ? t('lobby.offline') : m.isYou ? t('lobby.you') : m.isHost ? t('lobby.host') : '\u00a0'}</span>
                </div>
                <span className="lp-ready" aria-label={m.ready ? 'ready' : 'not ready'}>
                  {m.ready ? <Icon name="check" size={18} strokeWidth={2.6} /> : null}
                </span>
                {m.isYou && (
                  <button className="lp-action" onClick={() => setEditing(true)} aria-label={t('lobby.edit')}>
                    <Icon name="shirt" size={16} />
                  </button>
                )}
                {isHost && !m.isYou && (
                  <button className="lp-action" onClick={() => send({ t: 'kick', id: m.id })} aria-label={`${t('lobby.kick')} ${m.name}`}>
                    <Icon name="x" size={16} />
                  </button>
                )}
              </li>
            ))}
            {Array.from({ length: slots }, (_, i) => (
              <li key={`empty-${i}`} className="lobby-player empty">
                <span className="empty-avatar">
                  <Icon name="users" size={20} />
                </span>
                <span className="lp-sub">…</span>
              </li>
            ))}
          </ul>
          <p className="lobby-status" role="status">
            {status}
          </p>
          <div className="row gap">
            <button className="btn ghost" onClick={() => send({ t: 'leave' })} data-testid="leave">
              <Icon name="exit" size={18} />
              {t('lobby.leave')}
            </button>
            <button
              className={`btn xl grow ${me.ready ? 'secondary' : 'primary'}`}
              onClick={() => {
                send({ t: 'ready', ready: !me.ready });
                sfx.click();
              }}
              data-testid="ready"
              aria-pressed={me.ready}
            >
              {me.ready ? (
                <>
                  <Icon name="x" /> {t('lobby.unready')}
                </>
              ) : (
                <>
                  <Icon name="check" /> {t('lobby.ready')}
                </>
              )}
            </button>
          </div>
        </section>
      </div>
      <aside className="room-side">
        <Chat />
      </aside>
      {view.phase.kind === 'countdown' && <CountdownOverlay endsAt={view.phase.endsAt!} />}
      <EditProfile open={editing} onClose={() => setEditing(false)} />
    </main>
  );
}

function EditProfile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const view = useView();
  const send = useSend();
  const { t } = useI18n();
  const me = view.members.find((m) => m.id === view.you)!;
  const [name, setName] = useState(me.name);
  const [color, setColor] = useState(me.color);
  useEffect(() => {
    if (open) {
      setName(me.name);
      setColor(me.color);
    }
  }, [open, me.name, me.color]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('lobby.edit')}
      actions={
        <>
          <button className="btn ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              prefs.name = name;
              prefs.color = color;
              send({ t: 'profile', name, color });
              onClose();
            }}
          >
            {t('lobby.save')}
          </button>
        </>
      }
    >
      <ProfileFields name={name} setName={setName} color={color} setColor={setColor} />
    </Modal>
  );
}

export function CountdownOverlay({ endsAt }: { endsAt: number }) {
  const client = useClient();
  const { t } = useI18n();
  const [n, setN] = useState(() => Math.max(1, Math.ceil((endsAt - client.serverNow()) / 1000)));
  const last = useRef(-1);
  useEffect(() => {
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - client.serverNow()) / 1000));
      setN(left);
    }, 100);
    return () => clearInterval(id);
  }, [endsAt, client]);
  useEffect(() => {
    if (n !== last.current) {
      last.current = n;
      if (n > 0) sfx.count();
      else sfx.go();
    }
  }, [n]);
  return (
    <div className="overlay countdown" role="alert">
      <div className="overlay-kicker">{t('countdown.title')}</div>
      <div key={n} className="countdown-num">
        {n > 0 ? n : '⚽'}
      </div>
    </div>
  );
}
