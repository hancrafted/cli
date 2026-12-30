import type { Turns } from './workshop.types.ts';

export function takingTurns(): Turns {
  let tail = Promise.resolve();
  return async () => {
    const before = tail;
    let release: () => void = () => undefined;
    tail = new Promise<void>((resolve) => void (release = resolve));
    await before;
    return release;
  };
}
