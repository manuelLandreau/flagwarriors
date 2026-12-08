import { useEffect, useRef } from 'react';
import type { GameController } from '../game/controller';
import { createGame } from '../game/createGame';

export function GameCanvas({ controller }: { controller: GameController }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const game = createGame(ref.current, controller);
    return () => game.destroy(true);
  }, [controller]);

  return <div ref={ref} className="stage" />;
}
