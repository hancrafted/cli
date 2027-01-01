import { resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { createVitest } from 'vitest/node';

import { shardFrom } from './ci-shard.ts';

const repository = resolve(import.meta.dirname, '..');

const { CI, CI_SHARD } = process.env;
const original = { CI, CI_SHARD };

function setVariables(variables: Readonly<Record<string, string | undefined>>): void {
  for (const [name, value] of Object.entries(variables)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

async function filesOf(config: string, shard: string | undefined): Promise<string[]> {
  setVariables({ CI: 'true', CI_SHARD: shard });
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    const all = await vitest.globTestSpecifications();
    const own = vitest.config.shard === undefined ? all : await new vitest.config.sequence.sequencer(vitest).shard(all);
    return own.map(({ moduleId }) => moduleId).sort();
  } finally {
    await vitest.close();
  }
}

afterEach(() => setVariables(original));

describe('success cases', () => {
  it.each(['vitest.config.ts', 'vitest.acceptance.config.ts'])(
    'the two CI jobs of %s run each test file exactly once',
    async (config) => {
      // ARRANGE
      const every = await filesOf(config, undefined);

      // ACT
      const [first, second] = [await filesOf(config, '0/2'), await filesOf(config, '1/2')];

      // ASSERT
      expect(Math.min(first.length, second.length)).toBeGreaterThan(0);
      expect([...first, ...second].sort()).toEqual(every);
    },
  );
});

describe('failure cases', () => {
  it.each(['', '2/2', '1', '1/0', '-1/2', 'a/b'])('refuses the share "%s", so no job skips tests unseen', (share) => {
    // ARRANGE
    const variables = { CI: 'true', CI_SHARD: share };

    // ACT
    const act = () => shardFrom(variables);

    // ASSERT
    expect(act).toThrow('CI_SHARD must be the zero-based');
  });
});

describe('edge cases', () => {
  it('runs every test outside CI, also when a shell sets a share', () => {
    // ARRANGE
    const shells = [{}, { CI: 'true' }, { CI_SHARD: '0/2' }];

    // ACT
    const shares = shells.map((variables) => shardFrom(variables));

    // ASSERT
    expect(shares).toEqual([{}, {}, {}]);
  });
});
