import helpImage from '../assets/img/help.png';
import { useT } from '../i18n/useT';
import { Dialog } from './Dialog';

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog
      open={open}
      title={t('helpTitle')}
      onClose={onClose}
      actions={
        <button type="button" className="nes-btn is-primary" onClick={onClose}>
          {t('ok')}
        </button>
      }
    >
      <img className="help-image" src={helpImage} alt={`${t('warrior')} / ${t('tower')} / ${t('wall')}`} />
      <ol className="help-list">
        <li>{t('help1')}</li>
        <li>{t('help2')}</li>
        <li>{t('help3')}</li>
        <li>{t('help4')}</li>
        <li>{t('help5')}</li>
      </ol>
    </Dialog>
  );
}
