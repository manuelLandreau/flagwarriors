/** Small seeded PRNG (mulberry32) so a match can be replayed in tests. */
export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Inclusive on both ends. */
    int(min: number, max: number) {
      return min + Math.floor(next() * (max - min + 1));
    },
  };
}

export type Rng = ReturnType<typeof createRng>;
