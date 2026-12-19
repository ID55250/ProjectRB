import type { Position, Tile } from '../../shared/types.ts';
import { useCatalog } from '../lib/catalog.ts';
import { useI18n } from '../lib/i18n.ts';
import { TeamMark } from './Crest.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { Jersey } from './Jersey.tsx';

const EVENT_ICON: Record<string, IconName> = {
  goal: 'ball',
  header: 'ball',
  volley: 'bolt',
  'free-kick': 'target',
  penalty: 'target',
  overhead: 'bolt',
  solo: 'flame',
  'long-range': 'bolt',
  chip: 'ball',
  save: 'glove',
  assist: 'boot',
  'red-card': 'card',
  'hat-trick': 'star',
  tackle: 'boot',
  trophy: 'trophy',
  handball: 'hand',
  miss: 'x',
};

const ATMOS_ICON: Record<string, IconName> = { crowd: 'users', lights: 'light', pitch: 'grass', net: 'net' };

// x/y on a 40×60 vertical pitch (attacking upwards)
const POS_XY: Record<Position, [number, number][]> = {
  GK: [[20, 54]],
  CB: [[14, 45], [26, 45]],
  FB: [[6, 42], [34, 42]],
  DM: [[20, 38]],
  CM: [[13, 31], [27, 31]],
  AM: [[20, 22]],
  WG: [[6, 16], [34, 16]],
  ST: [[20, 9]],
};

function MiniPitch({ pos }: { pos: Position }) {
  return (
    <svg viewBox="0 0 40 60" className="mini-pitch" aria-hidden="true">
      <rect x="1" y="1" width="38" height="58" rx="3" fill="rgba(46,160,90,0.35)" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      <line x1="1" y1="30" x2="39" y2="30" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      <circle cx="20" cy="30" r="6" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      <rect x="11" y="1" width="18" height="8" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      <rect x="11" y="51" width="18" height="8" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      {POS_XY[pos].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill="#c8ff2e" stroke="#0a0f1c" strokeWidth="1" />
      ))}
    </svg>
  );
}

/** Content of one revealed He is Him tile. */
export function TileFace({ tile }: { tile: Tile }) {
  const { t } = useI18n();
  const cat = useCatalog();
  const label = t(`tile.${tile.kind}` as never);
  switch (tile.kind) {
    case 'year':
    case 'born':
    case 'minute':
      return (
        <div className={`tf tf-num tf-${tile.kind}`}>
          <span className="tf-big">{tile.value}</span>
          <span className="tf-label">{label}</span>
        </div>
      );
    case 'score':
      return (
        <div className="tf tf-num">
          <span className="tf-big">{tile.value}</span>
          <span className="tf-label">{tile.sub ?? label}</span>
        </div>
      );
    case 'comp': {
      const comp = cat.comp(tile.ref ?? '');
      return (
        <div className="tf">
          <span className="tf-comp" style={{ background: comp?.colors[0], color: comp?.colors[1] }}>
            {tile.value}
          </span>
          <span className="tf-label">{label}</span>
        </div>
      );
    }
    case 'stage':
      return (
        <div className="tf">
          <span className="tf-text">{tile.value}</span>
          <span className="tf-label">{label}</span>
        </div>
      );
    case 'team':
    case 'opp':
    case 'nation':
      return (
        <div className="tf">
          <span className="tf-mark">
            {tile.kind === 'opp' && <span className="tf-vs">{t('common.vs')}</span>}
            <TeamMark teamRef={tile.ref ?? ''} size={tile.ref?.startsWith('nat:') ? 30 : 44} />
          </span>
          <span className="tf-label">{label}</span>
        </div>
      );
    case 'shirt': {
      const ref = tile.ref ?? '';
      const club = ref.startsWith('nat:') ? undefined : cat.club(ref);
      return (
        <div className="tf">
          <Jersey hex={club?.colors[0] ?? '#f1f1f1'} trim={club?.colors[1]} label={tile.value ?? ''} size={54} />
          <span className="tf-label">{label}</span>
        </div>
      );
    }
    case 'position':
      return (
        <div className="tf">
          <MiniPitch pos={(tile.value ?? 'ST') as Position} />
          <span className="tf-label">{t(`pos.${tile.value}` as never)}</span>
        </div>
      );
    case 'event':
      return (
        <div className="tf">
          <Icon name={EVENT_ICON[tile.value ?? ''] ?? 'ball'} size={34} className={`tf-ico ev-${tile.value}`} />
          <span className="tf-text small">{t(`event.${tile.value}` as never)}</span>
        </div>
      );
    case 'venue':
      return (
        <div className="tf">
          <Icon name="pin" size={26} className="tf-ico" />
          <span className="tf-text small">{tile.value}</span>
        </div>
      );
    case 'manager':
      return (
        <div className="tf">
          <Icon name="whistle" size={24} className="tf-ico" />
          <span className="tf-text tiny">{tile.value}</span>
        </div>
      );
    default:
      return (
        <div className="tf tf-atmos">
          <Icon name={ATMOS_ICON[tile.kind] ?? 'stadium'} size={30} className="tf-ico" />
          <span className="tf-label">{label}</span>
        </div>
      );
  }
}
