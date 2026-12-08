import { ROOM_CODE_LENGTH } from '@flagwarriors/shared';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import logo from '../assets/img/fw.png';
import { LanguagePicker, SoundToggle } from '../components/Header';
import { HelpDialog } from '../components/HelpDialog';
import { useT } from '../i18n/useT';

export function HomePage() {
  const t = useT();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [help, setHelp] = useState(false);

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === ROOM_CODE_LENGTH) navigate(`/room/${code}`);
  };

  return (
    <main className="screen menu">
      <header className="menu-header">
        <LanguagePicker />
        <SoundToggle />
      </header>

      <section className="nes-container is-rounded menu-card">
        <h1 className="logo">
          <img src={logo} alt="Flag Warriors" width={517} height={87} />
        </h1>
        <p className="tagline">{t('tagline')}</p>
        <div className="duel" aria-hidden="true">
          <span className="sprite warrior-red" />
          <span className="sprite flag-red" />
          <span className="versus">VS</span>
          <span className="sprite flag-blue" />
          <span className="sprite warrior-blue" />
        </div>

        <nav className="menu-actions">
          <Link to="/play" className="nes-btn is-warning">
            {t('playRandom')}
          </Link>
          <Link to="/room/new" className="nes-btn is-primary">
            {t('createRoom')}
          </Link>
        </nav>

        <p className="separator">{t('or')}</p>

        <form className="join-form" onSubmit={join}>
          <label htmlFor="room-code">{t('joinRoom')}</label>
          <div className="join-row">
            <input
              id="room-code"
              className="nes-input code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              maxLength={ROOM_CODE_LENGTH}
              placeholder="ABCD"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <button
              type="submit"
              className={`nes-btn ${code.length === ROOM_CODE_LENGTH ? 'is-success' : 'is-disabled'}`}
              disabled={code.length !== ROOM_CODE_LENGTH}
            >
              {t('join')}
            </button>
          </div>
        </form>
      </section>

      <footer className="menu-footer">
        <button type="button" className="nes-btn" onClick={() => setHelp(true)}>
          ? {t('help')}
        </button>
        <a href="https://github.com/manuelLandreau/flagwarriors" target="_blank" rel="noreferrer" aria-label="GitHub">
          <i className="nes-icon github" />
        </a>
      </footer>
      <HelpDialog open={help} onClose={() => setHelp(false)} />
    </main>
  );
}
