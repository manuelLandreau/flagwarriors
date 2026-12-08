import Phaser from 'phaser';
import { IMAGES, SHEETS, SOUNDS, WARRIOR_ROWS } from './assets';

/** Loads every asset and declares the animations, then hands over to the battle. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    const { width, height } = this.scale;
    const frame = this.add.rectangle(width / 2, height / 2, 304, 24).setStrokeStyle(4, 0xffffff);
    const bar = this.add.rectangle(width / 2 - 148, height / 2, 0, 16, 0xffffff).setOrigin(0, 0.5);
    this.load.on('progress', (value: number) => {
      bar.width = 296 * value;
    });
    this.load.once('complete', () => frame.destroy());

    for (const [key, url] of Object.entries(IMAGES)) this.load.image(key, url);
    for (const [key, { url, ...size }] of Object.entries(SHEETS)) this.load.spritesheet(key, url, size);
    for (const key of SOUNDS) this.load.audio(key, `/sounds/${key}.mp3`);
  }

  async create() {
    for (const team of ['red', 'blue'] as const) {
      const texture = `warrior-${team}`;
      for (const [action, rows] of Object.entries(WARRIOR_ROWS)) {
        for (const [facing, row] of Object.entries(rows)) {
          this.anims.create({
            key: `${texture}-${action}-${facing}`,
            frames: this.anims.generateFrameNumbers(texture, { start: row * 5, end: row * 5 + 4 }),
            frameRate: action === 'walk' ? 10 : 14,
            repeat: action === 'walk' ? -1 : 0,
          });
        }
      }
    }
    this.anims.create({
      key: 'flag-red',
      frames: this.anims.generateFrameNumbers('flags', { start: 4, end: 7 }),
      frameRate: 5,
      repeat: -1,
    });
    this.anims.create({
      key: 'flag-blue',
      frames: this.anims.generateFrameNumbers('flags', { start: 8, end: 11 }),
      frameRate: 5,
      repeat: -1,
    });
    this.anims.create({
      key: 'skeleton-death',
      frames: this.anims.generateFrameNumbers('skeleton', { start: 40, end: 49 }),
      frameRate: 10,
    });
    this.anims.create({
      key: 'explosion',
      frames: this.anims.generateFrameNumbers('explosion', { start: 0, end: 15 }),
      frameRate: 30,
      hideOnComplete: true,
    });
    // Canvas text needs the pixel font to be ready.
    await document.fonts.load('16px "Press Start 2P"').catch(() => undefined);
    this.scene.start('battle');
  }
}
