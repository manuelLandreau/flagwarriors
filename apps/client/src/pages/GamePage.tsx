import { ARMY } from '@flagwarriors/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Chat } from '../components/Chat';
import { Dialog } from '../components/Dialog';
import { GameCanvas } from '../components/GameCanvas';
import { SoundToggle } from '../components/Header';
import { Hearts } from '../components/Hearts';
import { HelpDialog } from '../components/HelpDialog';
import { PixelIcon } from '../components/PixelIcon';
import { Toolbar } from '../components/Toolbar';
import { GameController, type GameState, type Mode } from '../game/controller';
import type { StringKey } from '../i18n/strings';
import { type Translate, useT } from '../i18n/useT';
import { getSocket } from '../net/socket';

const NOTICE_MS = 2500;

export function GamePage({ mode }: { mode: 'random' | 'private' }) {
  const location = useLocation();
  // A new key restarts everything when "Play again" targets the current URL.
  return <Game key={mode === 'random' ? location.key : 'private'} mode={mode} />;
}

function Game({ mode }: { mode: 'random' | 'private' }) {
  const params = useParams();
  const navigate = useNavigate();
  const [controller, setController] = useState<GameController | null>(null);

  // Only read the URL once: creating a room rewrites it with the new code.
  const [initialMode] = useState<Mode>(() =>
    mode === 'random'
      ? { kind: 'random' }
      : { kind: 'private', code: params.code === 'new' ? null : (params.code ?? null) },
  );

  useEffect(() => {
    const c = new GameController(getSocket(), initialMode, (code) => navigate(`/room/${code}`, { replace: true }));
    setController(c);
    c.start();
    return () => c.dispose();
  }, [initialMode, navigate]);

  if (!controller) return null;
  return <GameScreen controller={controller} />;
}

function useGameState(controller: GameController) {
  return useSyncExternalStore(controller.subscribe, controller.getState);
}

function GameScreen({ controller }: { controller: GameController }) {
  const state = useGameState(controller);
  const t = useT();
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  const [chat, setChat] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => controller.setChatOpen(chat), [chat, controller]);

  if (state.phase === 'connecting' || state.phase === 'searching' || state.phase === 'waiting_friend') {
    return <Waiting state={state} t={t} onCancel={() => navigate('/')} />;
  }

  const inBattle = state.phase === 'battle';
  const started = inBattle || state.phase === 'over';
  const leave = () => (state.phase === 'over' ? navigate('/') : setLeaving(true));

  return (
    <main className="screen game">
      <header className="hud-top">
        <button type="button" className="icon-button" onClick={leave} aria-label={t('leave')} title={t('leave')}>
          <PixelIcon name="back" />
        </button>
        <Hearts count={started ? state.lives.mine : ARMY.warriors} label={t('you')} />
        <Hearts count={started ? state.lives.theirs : ARMY.warriors} label={t('enemy')} enemy />
        <button
          type="button"
          className="icon-button chat-button"
          onClick={() => setChat(!chat)}
          aria-label={t('chat')}
          title={t('chat')}
          aria-pressed={chat}
        >
          <PixelIcon name="chat" />
          {state.unread > 0 && <span className="badge">{state.unread}</span>}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => setHelp(true)}
          aria-label={t('help')}
          title={t('help')}
        >
          <PixelIcon name="help" />
        </button>
        <SoundToggle />
      </header>

      <div className="stage-wrap">
        <GameCanvas controller={controller} />
        <NoticeBar state={state} t={t} />
        {chat && (
          <Chat lines={state.chat} onSend={(text) => controller.sendChat(text)} onClose={() => setChat(false)} />
        )}
      </div>

      <footer className="hud-bottom">
        {state.phase === 'setup' ? (
          <Toolbar controller={controller} state={state} />
        ) : (
          <div className="toolbar">
            {inBattle && <span className="hint">{t('battleHint')}</span>}
            {state.phase === 'over' && (
              <>
                <Link to="/" className="nes-btn">
                  {t('home')}
                </Link>
                <Link to="/play" className="nes-btn is-warning">
                  {t('playAgain')}
                </Link>
              </>
            )}
          </div>
        )}
      </footer>

      <HelpDialog open={help} onClose={() => setHelp(false)} />
      <ResultDialog state={state} t={t} />
      <Dialog
        open={leaving}
        title={t('leave')}
        onClose={() => setLeaving(false)}
        actions={
          <>
            <button type="button" className="nes-btn" onClick={() => setLeaving(false)}>
              {t('no')}
            </button>
            <button type="button" className="nes-btn is-error" onClick={() => navigate('/')}>
              {t('yes')}
            </button>
          </>
        }
      >
        <p>{t('sure')}</p>
      </Dialog>
      <Dialog
        open={state.error === 'setup_rejected'}
        title={t('error_setup_rejected')}
        onClose={() => controller.dismissError()}
        actions={
          <button type="button" className="nes-btn is-primary" onClick={() => controller.dismissError()}>
            {t('ok')}
          </button>
        }
      >
        <p>{t('help1')}</p>
      </Dialog>
    </main>
  );
}

function NoticeBar({ state, t }: { state: GameState; t: Translate }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!state.notice) return;
    setNow(Date.now());
    const timer = setTimeout(() => setNow(Date.now()), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [state.notice]);

  const fresh = state.notice && now - state.notice.at < NOTICE_MS;
  let text: string | null = null;
  if (fresh && state.notice) text = t(state.notice.key);
  else if (state.phase === 'setup' && !state.submitted) text = t('setupHint');
  if (!text) return null;
  return (
    <div className={`notice ${fresh ? 'is-fresh' : ''}`} role="status" key={state.notice?.at}>
      {text}
    </div>
  );
}

function Waiting({ state, t, onCancel }: { state: GameState; t: Translate; onCancel: () => void }) {
  const [copied, setCopied] = useState(false);
  const roomError = state.error && state.error !== 'setup_rejected' ? state.error : null;
  const message: StringKey =
    state.phase === 'connecting' ? 'connecting' : state.phase === 'searching' ? 'searching' : 'waitingFriend';

  const copy = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
  };

  return (
    <main className="screen menu">
      <section className="nes-container is-rounded menu-card waiting">
        {roomError ? (
          <p className="nes-text is-error">{t(`error_${roomError}`)}</p>
        ) : (
          <>
            <div className="duel" aria-hidden="true">
              <span className="sprite warrior-red walking" />
            </div>
            <p className="blink">{t(message)}</p>
            {state.phase === 'waiting_friend' && state.code && (
              <>
                <p>{t('shareCode')}</p>
                <p className="room-code">{state.code}</p>
                <button type="button" className="nes-btn is-primary" onClick={copy}>
                  {copied ? t('copied') : t('copyLink')}
                </button>
              </>
            )}
          </>
        )}
        <Link to="/" className="nes-btn" onClick={onCancel}>
          {roomError ? t('back') : t('cancel')}
        </Link>
      </section>
    </main>
  );
}

function ResultDialog({ state, t }: { state: GameState; t: Translate }) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const interrupted = state.phase !== 'over' && (state.opponentLeft || state.connectionLost);
  const open = !dismissed && (state.phase === 'over' || interrupted);

  let title = '';
  let reason = '';
  if (state.phase === 'over' && state.result) {
    const { winner, reason: why } = state.result;
    title = winner === null ? t('draw') : winner === state.side ? t('win') : t('lose');
    reason = why === 'flag' ? t('reasonFlag') : why === 'forfeit' ? t('reasonForfeit') : t('reasonAnnihilation');
  } else if (state.connectionLost) {
    title = t('connectionLost');
  } else if (state.opponentLeft) {
    title = t('opponentLeft');
  }

  const won = state.result?.winner === state.side;
  return (
    <Dialog
      open={open}
      title={title}
      onClose={() => setDismissed(true)}
      actions={
        <>
          <button type="button" className="nes-btn" onClick={() => navigate('/')}>
            {t('home')}
          </button>
          <button type="button" className="nes-btn is-warning" onClick={() => navigate('/play')}>
            {t('playAgain')}
          </button>
        </>
      }
    >
      {state.phase === 'over' && (
        <p className="result-icon" aria-hidden="true">
          <span className={`sprite ${won ? 'flag-red' : 'flag-blue'}`} />
        </p>
      )}
      {reason && <p>{reason}</p>}
    </Dialog>
  );
}
