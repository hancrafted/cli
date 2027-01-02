import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { configFrom } from '../config/project-setup.testing.ts';
import { createInitCommand } from '../index.ts';

const assets = treeAssets(sourceTreeRoot());

const OXFMT = join(sourceTreeRoot(), 'node_modules', '.bin', 'oxfmt');

let cwd: AbsolutePath;

const environment = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && !entry[0].startsWith('GIT_'),
    ),
  );

const sh = (command: string, args: string[]) => spawnSync(command, args, { cwd, encoding: 'utf8', env: environment() });

async function initProject(): Promise<Outcome> {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) =>
    request.command === 'git' ? real.proc.run(request) : { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  const ports = { ...real, proc: { ...real.proc, run } };
  const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
  sh('git', ['init', '--quiet', '-b', 'main']);
  return createInitCommand(ports, { version: '9.9.9', config: configFrom(undefined, cwd) }).run(
    ['--yes'],
    io,
    placeAt(cwd),
  );
}

beforeEach(() => {
  cwd = realpathSync(mkdtempSync(join(tmpdir(), 'init-records-'))) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('init output under the repository formatter', () => {
    it('leaves .hancrafted/manifest.json and hancrafted.config.yaml unchanged by oxfmt', async () => {
      // ARRANGE
      const files = ['.hancrafted/manifest.json', 'hancrafted.config.yaml'];
      // ACT
      const code = await initProject();
      const checked = sh(OXFMT, ['--check', ...files]);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(checked.status, checked.stdout + checked.stderr).toBe(0);
    });
  });
});
