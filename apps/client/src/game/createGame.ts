import { COLS, ROWS, TILE_SIZE } from '@flagwarriors/shared';
import Phaser from 'phaser';
import type { GameController } from './controller';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';

export function createGame(parent: HTMLElement, controller: GameController) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: COLS * TILE_SIZE,
    height: ROWS * TILE_SIZE,
    backgroundColor: '#212529',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 1 },
    banner: false,
    scene: [BootScene, BattleScene],
    callbacks: {
      preBoot: (g) => g.registry.set('controller', controller),
    },
  });
  return game;
}
