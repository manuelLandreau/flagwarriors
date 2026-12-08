import { ARMY, type PlacementKind, remaining } from '@flagwarriors/shared';
import type { GameController, GameState } from '../game/controller';
import { useT } from '../i18n/useT';
import { PixelIcon } from './PixelIcon';

const TOOLS: PlacementKind[] = ['warrior', 'tower', 'wall'];
const TOTAL: Record<PlacementKind, number> = { warrior: ARMY.warriors, tower: ARMY.towers, wall: ARMY.walls };

/** Bottom bar during the build phase: pick what to place, undo, ready. */
export function Toolbar({ controller, state }: { controller: GameController; state: GameState }) {
  const t = useT();
  if (state.submitted) {
    return (
      <div className="toolbar is-waiting">
        <span className="blink">{t('waitingOpponent')}</span>
      </div>
    );
  }
  const complete = controller.isSetupComplete;
  return (
    <div className="toolbar">
      <div className="tools">
        {TOOLS.map((tool) => {
          const left = remaining(state.setup, tool);
          return (
            <button
              key={tool}
              type="button"
              aria-pressed={state.tool === tool}
              aria-label={`${t(tool)} ${left}/${TOTAL[tool]}`}
              className={`tool ${state.tool === tool ? 'is-active' : ''} ${left === 0 ? 'is-empty' : ''}`}
              onClick={() => controller.selectTool(tool)}
            >
              <span className={`sprite icon-${tool}`} />
              <span className="tool-count">{left}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={`nes-btn icon-btn ${controller.canUndo ? '' : 'is-disabled'}`}
        disabled={!controller.canUndo}
        onClick={() => controller.undo()}
        aria-label={t('undo')}
        title={t('undo')}
      >
        <PixelIcon name="undo" />
      </button>
      <button
        type="button"
        className={`nes-btn ${complete ? 'is-success' : 'is-disabled'}`}
        disabled={!complete}
        onClick={() => controller.submit()}
      >
        {t('ready')}
      </button>
    </div>
  );
}
