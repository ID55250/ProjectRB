import { useEffect, useRef, type ReactNode } from 'react';
import type { CatalogPlayer, Club, MemberView, Standing } from '../../shared/types.ts';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { ClubBadge } from './Crest.tsx';
import { Flag } from './Flag.tsx';
import { Icon } from './Icon.tsx';
import { Jersey, initialOf } from './Jersey.tsx';

export function Modal({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('button, input, [tabindex]')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        {title && <h2 className="modal-title">{title}</h2>}
        <div className="modal-body">{children}</div>
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

/** One line player identity: flag · name · club badge. */
export function PlayerRow({ player, sub }: { player: CatalogPlayer; sub?: ReactNode }) {
  const cat = useCatalog();
  const club = cat.club(player.club);
  return (
    <span className="player-row">
      <Flag code={player.nat} size={16} title={cat.nation(player.nat)} />
      <span className="player-row-name">{player.name}</span>
      {sub}
      {club && (
        <span className="player-row-club" title={club.name}>
          <ClubBadge club={club} size={22} />
        </span>
      )}
    </span>
  );
}

export function ClubRow({ club }: { club: Club }) {
  const cat = useCatalog();
  return (
    <span className="player-row">
      <ClubBadge club={club} size={26} />
      <span className="player-row-name">{club.name}</span>
      <Flag code={club.country} size={14} title={cat.nation(club.country)} />
    </span>
  );
}

/** Big identity card for a footballer. */
export function PlayerCard({ player, compact = false, highlight }: { player: CatalogPlayer; compact?: boolean; highlight?: 'good' | 'bad' }) {
  const cat = useCatalog();
  const { t } = useI18n();
  const club = cat.club(player.club);
  return (
    <div className={`pcard${compact ? ' compact' : ''}${highlight ? ` ${highlight}` : ''}`}>
      <div className="pcard-top">
        <Flag code={player.nat} size={compact ? 16 : 22} title={cat.nation(player.nat)} />
        <span className="pos-chip">{t(`pos.${player.pos}` as never)}</span>
      </div>
      <div className="pcard-name">{player.name}</div>
      {club && (
        <div className="pcard-club">
          <ClubBadge club={club} size={compact ? 22 : 30} />
          <span>{club.name}</span>
        </div>
      )}
    </div>
  );
}

export function Avatar({ name, color, size = 40, dim }: { name: string; color: number; size?: number; dim?: boolean }) {
  return (
    <span className={`avatar${dim ? ' dim' : ''}`}>
      <Jersey color={color} label={initialOf(name)} size={size} />
    </span>
  );
}

/** Compact live standings strip. */
export function Standings({ standings, you, highlightDelta = false }: { standings: Standing[]; you: string; highlightDelta?: boolean }) {
  return (
    <ol className="standings" aria-label="Scores">
      {standings.map((s, i) => (
        <li key={s.id} className={`${s.id === you ? 'me' : ''}${s.left ? ' left' : ''}`}>
          <span className="st-rank">{i + 1}</span>
          <Avatar name={s.name} color={s.color} size={26} dim={s.left} />
          <span className="st-name">{s.name}</span>
          {highlightDelta && s.delta > 0 && <span className="st-delta">+{s.delta}</span>}
          <span className="st-score tabular">{s.score}</span>
        </li>
      ))}
    </ol>
  );
}

export function MemberName({ members, id }: { members: MemberView[]; id: string }) {
  const m = members.find((x) => x.id === id);
  return <>{m?.name ?? '—'}</>;
}

export function Pill({ icon, children, tone }: { icon?: Parameters<typeof Icon>[0]['name']; children: ReactNode; tone?: 'lime' | 'gold' | 'red' | 'cyan' }) {
  return (
    <span className={`pill${tone ? ` ${tone}` : ''}`}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </span>
  );
}
