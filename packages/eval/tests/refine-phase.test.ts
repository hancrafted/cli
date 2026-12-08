import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeDir, runBash, writeTree } from '../skills/refine/scripts/test-helpers.ts';

const PHASE_FILES: [string, string, string][] = [
  ['source.md', 'source', 'Calibration'],
  ['calibration.md', 'calibration', 'Intent'],
  ['intent.md', 'intent', 'Explore'],
  ['explore.md', 'explore', 'Spec phase: take the Template from the workflow and the ticket type'],
  ['spec.md', 'spec', 'coverage'],
  ['published.md', 'published', 'optional Evolve phase'],
  ['evolve.md', 'evolve', 'the Session is done'],
];

function session(files: string[]): string {
  const dir = makeDir('phase');
  writeTree(dir, Object.fromEntries(files.map((name) => [name, 'x\n'])));
  return dir;
}

describe('success cases', () => {
  it.each(PHASE_FILES)('reports the phase when %s is the latest file', (file, phase, next) => {
    // ARRANGE
    const dir = session([file]);
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(`Phase: ${phase}\n`);
    expect(result.stdout).toMatch(new RegExp(`^Next: .*${next}`, 'm'));
  });

  it('reads the latest of several files', () => {
    // ARRANGE
    const dir = session(['source.md', 'calibration.md', 'intent.md']);
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: intent\n');
  });
});

describe('failure cases', () => {
  it('prints the source phase for a missing folder', () => {
    // ARRANGE
    const missing = join(makeDir('phase'), 'absent');
    // ACT
    const result = runBash('phase.sh', [missing], makeDir('phase'));
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Phase: source\n');
    expect(result.stdout).toMatch(/^Next: /m);
  });

  it('refuses a call without a session folder', () => {
    // ARRANGE
    const cwd = makeDir('phase');
    // ACT
    const result = runBash('phase.sh', [], cwd);
    // ASSERT
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Usage');
  });
});

describe('edge cases', () => {
  it('prints the source phase for an empty folder', () => {
    // ARRANGE
    const dir = session([]);
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: source\n');
  });

  it('ignores files that are not phase files', () => {
    // ARRANGE
    const dir = session(['decisions.md', 'explore.brief.md']);
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: source\n');
  });

  it('lets the latest file win over a gap', () => {
    // ARRANGE
    const dir = session(['source.md', 'explore.md']);
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: explore\n');
  });

  it('accepts a folder name with spaces', () => {
    // ARRANGE
    const dir = join(makeDir('phase'), 'a b');
    writeTree(dir, { 'intent.md': 'x\n' });
    // ACT
    const result = runBash('phase.sh', [dir], dir);
    // ASSERT
    expect(result.stdout).toContain('Phase: intent\n');
  });
});
