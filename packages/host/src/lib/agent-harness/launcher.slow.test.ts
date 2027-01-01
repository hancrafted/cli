import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { launchCli } from './launcher.impure.ts';
import { hostPorts } from './variable-ports.impure.ts';

const workFolder = mkdtempSync(path.join(tmpdir(), 'evals-launcher-')) as AbsolutePath;
afterAll(() => rmSync(workFolder, { recursive: true, force: true }));

const ports = hostPorts({ PATH: '/bin:/usr/bin', GIT_DIR: '/outer/.git', CLAUDECODE: '1', KEPT: 'yes' });

const launch = (script: string, extra = {}) => ({
  command: 'bash',
  args: ['-c', script],
  cwd: workFolder,
  timeoutMilliseconds: 5_000,
  ...extra,
});

describe('success cases', () => {
  it('starts the process with the parent environment minus git variables and CLAUDECODE, plus the extras', async () => {
    // ARRANGE
    const request = launch('echo "$KEPT|${GIT_DIR-unset}|${CLAUDECODE-unset}|$EXTRA"', {
      environment: { EXTRA: 'added' },
    });
    const expected = 'yes|unset|unset|added\n';

    // ACT
    const result = await launchCli(ports, request);

    // ASSERT
    expect(result.stdout).toBe(expected);
  });
});

describe('failure cases', () => {
  it('applies the timeout', async () => {
    // ARRANGE
    const overrun = launch('sleep 30', { timeoutMilliseconds: 100 });

    // ACT
    const result = await launchCli(ports, overrun);

    // ASSERT
    expect(result.timedOut).toBe(true);
  });
});

describe('edge cases', () => {
  it('reports the exit code of a failing process', async () => {
    // ARRANGE
    const failing = launch('exit 4');
    const expected = 4;

    // ACT
    const result = await launchCli(ports, failing);

    // ASSERT
    expect(result.exitCode).toBe(expected);
  });
});
