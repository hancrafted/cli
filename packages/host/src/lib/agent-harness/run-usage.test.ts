import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AbsolutePath, AgentName } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { nodeFs } from '../node-fs.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

const MKFIFO = '/usr/bin/mkfifo';

const RUN_MILLISECONDS = 1234;
const REPORT = JSON.stringify({
  modelMetrics: { a: { usage: { inputTokens: 9, cacheReadTokens: 4, outputTokens: 2 } } },
});

const argumentAfter = (args: readonly string[], flag: string): string | undefined =>
  args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;

async function runInFolder(agent: AgentName, report: string | undefined) {
  const ports = memoryPorts({
    respond: (request, files) => {
      const file = argumentAfter(request.args, '--usage-output-file');
      if (file !== undefined && report !== undefined) files.write(file, report);
      return { code: 0, stdout: '', stderr: '', milliseconds: RUN_MILLISECONDS };
    },
  });
  const place = { kind: 'folder' as const, root: '/work' as AbsolutePath };
  const answer = await hostAgentHarness({ ...ports, dial: undefined }).run({ agent, message: 'hi', place });
  const file = argumentAfter(ports.ran()[0]?.args ?? [], '--usage-output-file');
  return { answer, ports, file };
}

const made: string[] = [];

afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function plantedReport(): string {
  const folder = mkdtempSync(join(realpathSync(tmpdir()), 'usage-outside-'));
  made.push(folder);
  writeFileSync(join(folder, 'usage.json'), REPORT);
  return folder;
}

const PLANTS: Record<string, (file: string) => void> = {
  'a link to a file': (file) => symlinkSync(join(plantedReport(), 'usage.json'), file),
  'a pipe': (file) => {
    execFileSync(MKFIFO, [file]);
  },
  'a folder that leads elsewhere': (file) => {
    const folder = dirname(file);
    renameSync(folder, `${folder}-moved`);
    made.push(`${folder}-moved`);
    symlinkSync(plantedReport(), folder);
  },
  'a folder': (file) => {
    mkdirSync(file);
  },
};

async function runThatPlants(plant: (file: string) => void) {
  const respond = (request: { readonly args: readonly string[] }) => {
    plant(argumentAfter(request.args, '--usage-output-file') ?? '');
    return { code: 0, stdout: '', stderr: '', milliseconds: RUN_MILLISECONDS };
  };
  const ports = { ...memoryPorts({ respond }), fs: nodeFs, dial: undefined };
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'usage-run-'))) as AbsolutePath;
  made.push(root);
  return hostAgentHarness(ports).run({ agent: 'copilot', message: 'hi', place: { kind: 'folder', root } });
}

describe('success cases', () => {
  it('times the CLI process of a run', async () => {
    // ARRANGE
    const expected = RUN_MILLISECONDS;

    // ACT
    const { answer } = await runInFolder('claude', undefined);

    // ASSERT
    expect(answer.milliseconds).toBe(expected);
  });

  it('reads the usage report of Copilot from outside the folder of the run, and removes it', async () => {
    // ARRANGE
    const expected = { inputTokens: 9, cachedInputTokens: 4, outputTokens: 2 };

    // ACT
    const { answer, ports, file } = await runInFolder('copilot', REPORT);

    // ASSERT
    expect(answer.usage).toStrictEqual(expected);
    expect(file?.startsWith('/work/')).toBe(false);
    expect(ports.fs.kindOf(file as AbsolutePath, false)).toBeUndefined();
  });
});

describe('failure cases', () => {
  it('answers without usage when Copilot wrote no report, such as a run stopped at its timeout', async () => {
    // ARRANGE
    const expected = RUN_MILLISECONDS;

    // ACT
    const { answer } = await runInFolder('copilot', undefined);

    // ASSERT
    expect([answer.milliseconds, answer.usage]).toEqual([expected, undefined]);
  });

  it.skipIf(process.platform === 'win32').each(Object.entries(PLANTS))(
    'reads nothing through %s',
    async (_name, plant) => {
      // ARRANGE
      const nothing = undefined;

      // ACT
      const answer = await runThatPlants(plant);

      // ASSERT
      expect(answer.usage).toBe(nothing);
    },
  );
});

describe('edge cases', () => {
  it('asks no other CLI for a usage report', async () => {
    // ARRANGE
    const nothing = undefined;

    // ACT
    const { file } = await runInFolder('claude', REPORT);

    // ASSERT
    expect(file).toBe(nothing);
  });
});
