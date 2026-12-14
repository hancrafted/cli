import { describe, expect, it } from 'vitest';

import { bashRunner, makeDir, writeTree } from './test-helpers.ts';

const runBash = bashRunner(import.meta.dirname);

function session(files: string[]): string {
  const dir = makeDir('phase');
  writeTree(dir, Object.fromEntries(files.map((file) => [file, 'x\n'])));
  return dir;
}

const CHAIN = ['source.md', 'calibration.md', 'intent.md', 'explore.md', 'spec.md', 'published.md'];

describe('success cases', () => {
  it('names the Source fetch for an empty Session', async () => {
    // ARRANGE
    const dir = session([]);
    // ACT
    const result = await runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Phase: source\n');
  });

  it('names the optional Evolve Phase once the ticket is published', async () => {
    // ARRANGE
    const dir = session(CHAIN);
    // ACT
    const result = await runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: published\n');
    expect(result.stdout).toMatch(/^Next: .*optional Evolve phase/m);
  });

  it('reports the Session done once evolve.md exists', async () => {
    // ARRANGE
    const dir = session([...CHAIN, 'evolve.md']);
    // ACT
    const result = await runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: evolve\n');
    expect(result.stdout).toContain('Next: Nothing: the Session is done\n');
  });
});

describe('failure cases', () => {
  it('exits 2 with usage when no Session folder is given', async () => {
    // ARRANGE
    const dir = makeDir('phase');
    const usageExit = 2;
    // ACT
    const result = await runBash('phase.sh', [], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain('Usage:');
  });
});

describe('edge cases', () => {
  it('keeps the earlier Phase when only a later file is missing from the chain', async () => {
    // ARRANGE
    const dir = session(['source.md', 'calibration.md']);
    // ACT
    const result = await runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: calibration\n');
    expect(result.stdout).toMatch(/^Next: .*Intent phase/m);
  });
});
