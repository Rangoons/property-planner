import type { Timer } from '../persistence';

/** A clock that only moves when the test says so. */
export interface ManualClock extends Timer {
  /** Moves time forward, running any callbacks that come due and letting their async work finish. */
  advance(ms: number): Promise<void>;
}

export function createManualClock(): ManualClock {
  let now = 0;
  let nextHandle = 1;
  const pending = new Map<number, { at: number; callback: () => void }>();
  const settle = () => new Promise<void>((resolve) => queueMicrotaskLoop(resolve));
  return {
    set(callback, delayMs) {
      const handle = nextHandle++;
      pending.set(handle, { at: now + delayMs, callback });
      return handle;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
    async advance(ms) {
      const until = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= until).sort(([, a], [, b]) => a.at - b.at)[0];
        if (!due) break;
        const [handle, { at, callback }] = due;
        pending.delete(handle);
        now = at;
        callback();
        await settle();
      }
      now = until;
      await settle();
    },
  };
}

/** Lets a few rounds of promise callbacks run, enough for in-memory storage. */
function queueMicrotaskLoop(done: () => void, rounds = 10): void {
  if (rounds === 0) return done();
  void Promise.resolve().then(() => queueMicrotaskLoop(done, rounds - 1));
}
