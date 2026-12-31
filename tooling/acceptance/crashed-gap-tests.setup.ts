import { afterAll, afterEach } from 'vitest';

const crashes: string[] = [];

afterEach(({ task }) => {
  if (task.fails !== true) return;
  const errors = (task.result?.errors ?? []).filter(
    ({ name, code }) => name !== 'AssertionError' || code === 'ERR_ASSERTION',
  );
  crashes.push(...errors.map(({ message }) => `${task.name}: ${message}`));
});

afterAll(() => {
  if (crashes.length > 0) throw new Error(`A gap test must fail at its claim, not in a crash:\n${crashes.join('\n')}`);
});
