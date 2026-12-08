import { LANGS, type Lang } from '../i18n/strings';
import { useT } from '../i18n/useT';
import { settings, useSettings } from '../settings';
import { PixelIcon } from './PixelIcon';

export function SoundToggle() {
  const { sound } = useSettings();
  const t = useT();
  return (
    <button
      type="button"
      className={`icon-button ${sound ? '' : 'is-muted'}`}
      aria-pressed={sound}
      aria-label={t('sound')}
      title={t('sound')}
      onClick={() => settings.update({ sound: !sound })}
    >
      <PixelIcon name={sound ? 'soundOn' : 'soundOff'} />
    </button>
  );
}

export function LanguagePicker() {
  const { lang } = useSettings();
  const t = useT();
  return (
    <div className="nes-select is-dark lang-picker">
      <select
        aria-label={t('language')}
        value={lang}
        onChange={(e) => settings.update({ lang: e.target.value as Lang })}
      >
        {LANGS.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
