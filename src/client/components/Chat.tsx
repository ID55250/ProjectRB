import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_MAX } from '../../shared/protocol.ts';
import { useI18n } from '../lib/i18n.ts';
import { useSend, useView } from '../net/GameContext.tsx';
import { Icon } from './Icon.tsx';
import { Avatar } from './ui.tsx';

/** Room chat. In "Who is he?" every message gets Yes / No / Maybe reactions. */
export function Chat({ askMode = false, className = '' }: { askMode?: boolean; className?: string }) {
  const view = useView();
  const send = useSend();
  const { t } = useI18n();
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const count = view.chat.length;
  const lastId = view.chat.at(-1)?.id;

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastId, count]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const submit = () => {
    const v = text.trim();
    if (!v) return;
    send({ t: 'chat', text: v });
    setText('');
    stick.current = true;
  };

  return (
    <section className={`chat ${className}`} aria-label={t('chat.title')}>
      <div className="chat-list" ref={listRef} aria-live="polite">
        {view.chat.length === 0 && <div className="chat-empty">{t('chat.empty')}</div>}
        {view.chat.map((m) => {
          if (m.by === 'system') {
            return (
              <div key={m.id} className="chat-system">
                {m.text}
              </div>
            );
          }
          const mine = m.by === view.you;
          const r = m.reactions;
          const my = (['yes', 'no', 'maybe'] as const).find((k) => r[k].includes(view.you));
          const showReactions = askMode || r.yes.length + r.no.length + r.maybe.length > 0;
          return (
            <div key={m.id} className={`chat-msg${mine ? ' mine' : ''}`}>
              <Avatar name={m.name} color={m.color} size={24} />
              <div className="chat-bubble">
                <div className="chat-name">{m.name}</div>
                <div className="chat-text">{m.text}</div>
                {showReactions && (
                  <div className="chat-reacts">
                    {(['yes', 'no', 'maybe'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={`react ${k}${my === k ? ' on' : ''}`}
                        disabled={mine}
                        onClick={() => send({ t: 'react', id: m.id, r: k })}
                        aria-pressed={my === k}
                      >
                        {k === 'yes' ? '✓' : k === 'no' ? '✗' : '?'} {t(`chat.${k}`)}
                        {r[k].length > 0 && <b>{r[k].length}</b>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={text}
          maxLength={CHAT_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder={askMode ? t('chat.placeholderWho') : t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          data-testid="chat-input"
        />
        <button type="submit" className="btn icon-btn" aria-label={t('chat.send')} disabled={!text.trim()}>
          <Icon name="send" size={18} />
        </button>
      </form>
    </section>
  );
}
