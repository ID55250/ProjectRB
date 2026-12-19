import { useState } from 'react';
import { JERSEY_COLORS, MODE_CONFIG } from '../../shared/modes.ts';
import { cleanName, isRoomCode } from '../../shared/protocol.ts';
import type { MatchLength, ModeId } from '../../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { Jersey, initialOf } from '../components/Jersey.tsx';
import { ModeArt } from '../components/ModeArt.tsx';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { prefs } from '../lib/prefs.ts';
import { sfx } from '../lib/sound.ts';
import { createRoom, roomInfo } from '../net/client.ts';
import { HowToPlay } from './HowToPlay.tsx';

const MODES: ModeId[] = ['club', 'who', 'him'];
const LENGTHS: MatchLength[] = ['short', 'standard', 'long'];

export function ProfileFields({ name, setName, color, setColor }: { name: string; setName: (v: string) => void; color: number; setColor: (v: number) => void }) {
  const { t } = useI18n();
  return (
    <div className="profile">
      <div className="profile-avatar">
        <Jersey color={color} label={initialOf(name || '?')} size={72} />
      </div>
      <div className="profile-fields">
        <label className="field">
          <span className="field-label">{t('home.name')}</span>
          <input
            value={name}
            maxLength={16}
            placeholder={t('home.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
            data-testid="name-input"
          />
        </label>
        <div className="field">
          <span className="field-label">{t('home.kit')}</span>
          <div className="swatches" role="radiogroup" aria-label={t('home.kit')}>
            {JERSEY_COLORS.map((hex, i) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={color === i}
                className={`swatch${color === i ? ' on' : ''}`}
                style={{ background: hex }}
                onClick={() => {
                  setColor(i);
                  sfx.click();
                }}
                aria-label={`Kit ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Home({ onEnter }: { onEnter: (code: string) => void }) {
  const { t } = useI18n();
  const cat = useCatalog();
  const [name, setName] = useState(prefs.name);
  const [color, setColor] = useState(prefs.color);
  const [mode, setMode] = useState<ModeId>('club');
  const [length, setLength] = useState<MatchLength>('standard');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState('');
  const [howTo, setHowTo] = useState<ModeId | null>(null);

  const saveProfile = (): boolean => {
    const clean = cleanName(name);
    if (!clean) {
      setError(t('home.needName'));
      document.querySelector<HTMLInputElement>('[data-testid="name-input"]')?.focus();
      return false;
    }
    prefs.name = clean;
    prefs.color = color;
    return true;
  };

  const create = async () => {
    setError('');
    if (!saveProfile()) return;
    setBusy('create');
    sfx.select();
    try {
      onEnter(await createRoom(mode, length));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const join = async () => {
    setError('');
    if (!saveProfile()) return;
    const c = code.trim();
    if (!isRoomCode(c)) {
      setError(t('home.badCode'));
      return;
    }
    setBusy('join');
    try {
      const info = await roomInfo(c);
      if (!info) setError(t('home.noRoom'));
      else if (!info.joinable) setError(info.players >= info.max ? t('home.full') : t('home.inProgress'));
      else {
        sfx.select();
        onEnter(c);
        return;
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  };

  return (
    <main className="home">
      <section className="hero">
        <h1 className="hero-title">
          <span className="hero-kicker">RB10</span>
          {t('app.title')}
        </h1>
        <p className="hero-sub">{t('app.tagline')}</p>
      </section>

      <section className="panel">
        <ProfileFields name={name} setName={setName} color={color} setColor={setColor} />
      </section>

      <section className="panel">
        <h2 className="section-title">{t('home.pickMode')}</h2>
        <div className="mode-grid" role="radiogroup" aria-label={t('home.pickMode')}>
          {MODES.map((m) => {
            const cfg = MODE_CONFIG[m];
            return (
              <div key={m} className={`mode-card mode-${m}${mode === m ? ' on' : ''}`}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  className="mode-card-main"
                  onClick={() => {
                    setMode(m);
                    sfx.click();
                  }}
                  data-testid={`mode-${m}`}
                >
                  <ModeArt mode={m} />
                  <span className="mode-name">{t(`mode.${m}`)}</span>
                  <span className="mode-tag">{t(`mode.${m}.tag`)}</span>
                  <span className="mode-meta">
                    <Icon name="users" size={14} /> {t('home.players', { min: cfg.minPlayers, max: cfg.maxPlayers })}
                  </span>
                </button>
                <button type="button" className="mode-help" onClick={() => setHowTo(m)} aria-label={`${t('home.howTo')}: ${t(`mode.${m}`)}`}>
                  <Icon name="question" size={16} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="segmented" role="radiogroup" aria-label={t('lobby.length')}>
          {LENGTHS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={length === l} className={length === l ? 'on' : ''} onClick={() => setLength(l)}>
              <b>{t(`len.${l}`)}</b>
              <small>{t('len.rounds', { n: MODE_CONFIG[mode].rounds[l] })}</small>
            </button>
          ))}
        </div>
        <button className="btn primary xl block" onClick={create} disabled={busy !== null} data-testid="create-room">
          <Icon name="play" />
          {busy === 'create' ? t('home.creating') : t('home.create')}
        </button>

        <div className="divider">
          <span>{t('home.or')}</span>
        </div>
        <form
          className="join-row"
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <input
            className="code-input"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="000000"
            aria-label={t('home.code')}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            data-testid="code-input"
          />
          <button className="btn secondary" type="submit" disabled={busy !== null || code.length !== 6} data-testid="join-room">
            {busy === 'join' ? t('home.joining') : t('home.join')}
            <Icon name="arrowRight" size={18} />
          </button>
        </form>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <footer className="foot">
        <p>{t('home.snapshot', { snapshot: cat.raw.stats.snapshot, players: cat.raw.players.length, moments: cat.raw.stats.moments })}</p>
        <p>{t('about.credits')}</p>
      </footer>
      <HowToPlay mode={howTo} onClose={() => setHowTo(null)} />
    </main>
  );
}
