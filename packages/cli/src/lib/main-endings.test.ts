import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');

function runWithoutReader(args: readonly string[], closed: 'stdout' | 'stderr') {
  const child = spawn(process.execPath, [ENTRY, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  const open = closed === 'stdout' ? child.stderr : child.stdout;
  let text = '';
  child[closed].destroy();
  open.on('data', (chunk: Buffer) => void (text += chunk.toString()));
  return new Promise<{ code: number | null; text: string }>((resolve) => {
    child.on('close', (code) => resolve({ code, text }));
  });
}

describe('success cases', () => {
  it('ends with the code of the command when only the unused stderr has no reader', async () => {
    // ARRANGE
    const args = ['adr', 'packs', 'list'];
    // ACT
    const actual = await runWithoutReader(args, 'stderr');
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.text).toContain('core (required)');
  });
});

describe('failure cases', () => {
  it('ends with 3 and no stack when the reader of stdout is gone', async () => {
    // ARRANGE
    const args = ['adr', 'packs', 'list'];
    // ACT
    const actual = await runWithoutReader(args, 'stdout');
    // ASSERT
    expect(actual.text).toMatch(/^hancrafted: the output could not be written in full: .*EPIPE\n.+\n$/);
    expect(actual.code).toBe(3);
  });
});

describe('edge cases', () => {
  it('ends with 3 when nobody can read the error message either', async () => {
    // ARRANGE
    const args = ['nope'];
    // ACT
    const actual = await runWithoutReader(args, 'stderr');
    // ASSERT
    expect(actual).toEqual({ code: 3, text: '' });
  });
});
