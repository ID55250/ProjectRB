import type { ModeId } from '../../shared/types.ts';
import { Modal } from '../components/ui.tsx';
import { ModeArt } from '../components/ModeArt.tsx';
import { useI18n } from '../lib/i18n.ts';

export function HowToPlay({ mode, onClose }: { mode: ModeId | null; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal
      open={mode !== null}
      onClose={onClose}
      title={mode ? `${t('how.title')} · ${t(`mode.${mode}`)}` : ''}
      actions={
        <button className="btn primary" onClick={onClose}>
          {t('how.ok')}
        </button>
      }
    >
      {mode && (
        <div className="howto">
          <ModeArt mode={mode} />
          <ol>
            {([1, 2, 3] as const).map((n) => (
              <li key={n}>{t(`how.${mode}.${n}`)}</li>
            ))}
          </ol>
        </div>
      )}
    </Modal>
  );
}
