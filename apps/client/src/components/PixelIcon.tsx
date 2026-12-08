/** 9x9 pixel-art icons, drawn with SVG rects so they stay crisp at any size. */
const ICONS = {
  back: [
    '...#.....',
    '..##.....',
    '.#######.',
    '#########',
    '.#######.',
    '..##.....',
    '...#.....',
    '.........',
    '.........',
  ],
  undo: [
    '..#......',
    '.##......',
    '#######..',
    '.##....#.',
    '..#.....#',
    '........#',
    '.......#.',
    '.#####...',
    '.........',
  ],
  soundOn: [
    '....#....',
    '...##..#.',
    '####.#..#',
    '#..#.#..#',
    '#..#.#..#',
    '####.#..#',
    '...##..#.',
    '....#....',
    '.........',
  ],
  soundOff: [
    '....#....',
    '...##....',
    '####.##.#',
    '#..#..##.',
    '#..#..##.',
    '####.##.#',
    '...##....',
    '....#....',
    '.........',
  ],
  chat: [
    '.#######.',
    '#.......#',
    '#.#.#.#.#',
    '#.......#',
    '.###.###.',
    '...#.#...',
    '....##...',
    '.........',
    '.........',
  ],
  help: [
    '..####...',
    '.#....#..',
    '......#..',
    '....##...',
    '...#.....',
    '...#.....',
    '.........',
    '...#.....',
    '.........',
  ],
} as const;

export type IconName = keyof typeof ICONS;

export function PixelIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  const rows = ICONS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
      fill="currentColor"
    >
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          // biome-ignore lint/suspicious/noArrayIndexKey: static bitmap
          cell === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} /> : null,
        ),
      )}
    </svg>
  );
}
