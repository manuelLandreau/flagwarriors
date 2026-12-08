type Handler = (...args: never[]) => void;

/** Minimal typed event emitter, so the game logic does not depend on Phaser. */
export class Emitter<Events extends Record<string, unknown[]>> {
  private readonly handlers = new Map<keyof Events, Set<Handler>>();

  on<E extends keyof Events>(event: E, handler: (...args: Events[E]) => void): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const h = handler as unknown as Handler;
    set.add(h);
    return () => set.delete(h);
  }

  emit<E extends keyof Events>(event: E, ...args: Events[E]) {
    for (const handler of this.handlers.get(event) ?? []) {
      (handler as unknown as (...a: Events[E]) => void)(...args);
    }
  }

  clear() {
    this.handlers.clear();
  }
}
