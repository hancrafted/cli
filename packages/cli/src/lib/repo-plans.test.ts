import { resolve } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { compose } from './compose.impure.ts';
import { verifySettingsAt } from './verify-settings-at.testing.ts';

const repository = resolve(process.cwd(), '..', '..') as AbsolutePath;

function portsWithOneCodeChange(): Ports {
  const ports = nodePorts();
  const run: Ports['proc']['run'] = async ({ args }) => ({
    code: 0,
    stdout: args[0] === 'diff' ? 'packages/cli/src/main.ts' : 'abc',
    stderr: '',
    milliseconds: 0,
  });
  return { ...ports, proc: { ...ports.proc, run } };
}

async function phasesOf(plan: string): Promise<string[][]> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: () => undefined, readStdin: async () => '' };
  const ports = portsWithOneCodeChange();
  const settings = await verifySettingsAt(ports, repository);
  const verify = compose(ports, repository, settings).find((command) => command.name === 'verify');
  await verify?.run([plan, '--dry-run'], io, placeAt(repository));
  return printed
    .join('')
    .split('\n')
    .filter((line) => /^ {2}phase \d+: /.test(line))
    .map((line) => line.replace(/^ {2}phase \d+: /, '').split(', '));
}

async function stepsOfTheProject() {
  const { readVerifySettings } = await verifySettingsAt(nodePorts(), repository);
  const answer = await readVerifySettings?.();
  if (answer?.kind !== 'resolved') throw new Error(answer?.lines.join('\n'));
  return answer.value.verify.steps;
}

const phaseOfStep = (phases: readonly string[][], step: string): number =>
  phases.findIndex((names) => names.includes(step));

describe('success cases', () => {
  describe('the plans of this repository', () => {
    it('push runs the gate steps that sit outside the shared plan: dead code, the binary build and the binary smoke test', async () => {
      // ARRANGE
      const gateSteps = ['fallow-dead-code', 'build-bin', 'binary-smoke'];
      // ACT
      const phases = await phasesOf('push');
      // ASSERT
      expect(gateSteps.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true, true]);
    });

    it('push builds the binary before it runs the binary smoke test', async () => {
      // ARRANGE
      // ACT
      const phases = await phasesOf('push');
      // ASSERT
      expect(phaseOfStep(phases, 'build-bin')).toBeLessThan(phaseOfStep(phases, 'binary-smoke'));
    });

    it.each(['static', 'all', 'push'])(
      '%s checks the synced ADRs, the embedded asset table and the generated fallow config',
      async (plan) => {
        // ARRANGE
        const steps = ['adr-sync', 'gen-embedded', 'gen-fallowrc'];
        // ACT
        const phases = await phasesOf(plan);
        // ASSERT
        expect(steps.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true, true]);
      },
    );

    it('commit checks the synced ADRs and the generated fallow config, so a hand edit of either fails at pre-commit', async () => {
      // ARRANGE
      const steps = ['adr-sync', 'gen-fallowrc'];
      // ACT
      const phases = await phasesOf('commit');
      // ASSERT
      expect(steps.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true]);
    });

    it.each(['all', 'push', 'build'])(
      '%s smokes the binary in an empty folder after it builds the binary',
      async (plan) => {
        // ARRANGE
        const steps = ['build-bin', 'binary-smoke'];
        // ACT
        const phases = await phasesOf(plan);
        // ASSERT
        const [built, smoked] = steps.map((step) => phaseOfStep(phases, step));
        expect(built).toBeGreaterThanOrEqual(0);
        expect(smoked).toBeGreaterThan(built);
      },
    );

    it('build checks the linux asset after it builds the linux binary', async () => {
      // ARRANGE
      const steps = ['build-bin-linux-x64', 'linux-asset'];
      // ACT
      const phases = await phasesOf('build');
      // ASSERT
      const [built, checked] = steps.map((step) => phaseOfStep(phases, step));
      expect(built).toBeGreaterThanOrEqual(0);
      expect(checked).toBeGreaterThan(built);
    });

    it('build compares the init render with typescript-ai-harness after it builds the binary', async () => {
      // ARRANGE
      const steps = ['build-bin', 'parity-init'];
      // ACT
      const phases = await phasesOf('build');
      // ASSERT
      const [built, compared] = steps.map((step) => phaseOfStep(phases, step));
      expect(built).toBeGreaterThanOrEqual(0);
      expect(compared).toBeGreaterThan(built);
    });

    it('unit runs the fast tests alone, and slow runs the whole slow lane after the browser install', async () => {
      // ARRANGE
      const expected = { unit: [['test']], slow: [['browser'], ['slow']] };
      // ACT
      const phases = { unit: await phasesOf('unit'), slow: await phasesOf('slow') };
      // ASSERT
      expect(phases).toEqual(expected);
    });

    it('acceptance runs the Acceptance suites alone, and build leaves them to it', async () => {
      // ARRANGE
      const expected = [['acceptance']];
      // ACT
      const phases = await phasesOf('acceptance');
      const inBuild = (await phasesOf('build')).flat();
      // ASSERT
      expect(phases).toEqual(expected);
      expect(inBuild).not.toContain('acceptance');
    });

    it.each(['static', 'all', 'push'])('%s refuses a changed Acceptance suite', async (plan) => {
      // ARRANGE
      const step = 'acceptance-lock';
      // ACT
      const phases = await phasesOf(plan);
      // ASSERT
      expect(phaseOfStep(phases, step)).toBe(0);
    });

    it('commit checks the format and the lint of the whole tree beside the types and the changed tests', async () => {
      // ARRANGE
      const checks = ['format', 'lint', 'typecheck', 'test'];
      // ACT
      const phases = await phasesOf('commit');
      // ASSERT
      expect(checks.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true, true, true]);
    });
  });
});

describe('failure cases', () => {
  describe('the plans of this repository', () => {
    it.each(['quick', 'commit', 'all', 'push', 'static', 'build'])('%s runs no step twice', async (plan) => {
      // ARRANGE
      // ACT
      const names = (await phasesOf(plan)).flat();
      // ASSERT
      expect(names.length).toBeGreaterThan(0);
      expect(new Set(names).size).toBe(names.length);
    });

    it.each(['quick', 'commit', 'all', 'push', 'static', 'unit', 'slow', 'nightly', 'build', 'acceptance', 'mutation'])(
      '%s runs no two bun compiles in one phase, since concurrent compiles in one folder can share a temp file',
      async (plan) => {
        // ARRANGE
        const compiles = await bunCompileSteps();
        // ACT
        const crowded = (await phasesOf(plan)).filter((names) => names.filter((name) => compiles.has(name)).length > 1);
        // ASSERT
        expect(compiles.size).toBeGreaterThan(0);
        expect(crowded).toEqual([]);
      },
    );
  });
});

async function bunCompileSteps(): Promise<Set<string>> {
  const manifest = nodePorts().fs.read(`${repository}/package.json` as AbsolutePath);
  const { scripts } = JSON.parse(manifest.kind === 'text' ? manifest.text : '{}') as {
    scripts: Record<string, string>;
  };
  const expand = (text: string, seen: ReadonlySet<string>): string =>
    [...text.matchAll(/\bnpm run (?:-s )?([\w:.-]+)/g)]
      .map((match) => match[1] ?? '')
      .filter((name) => !seen.has(name))
      .reduce((all, name) => `${all} ${expand(scripts[name] ?? '', new Set([...seen, name]))}`, text);
  const runsCompile = (step: { command: string; args: readonly string[] }): boolean =>
    /\bbun build\b.*--compile\b/.test(expand([step.command, ...step.args].join(' '), new Set()));
  const steps = Object.entries(await stepsOfTheProject());
  return new Set(steps.filter(([, step]) => runsCompile(step)).map(([name]) => name));
}

describe('edge cases', () => {
  describe('the plans of this repository', () => {
    it('keeps the synced-ADR, embedded-table and fallow-config checks on the docs lane, which a docs-only change still runs', async () => {
      // ARRANGE
      const checks = ['adr-sync', 'gen-embedded', 'gen-fallowrc'];
      // ACT
      const steps = await stepsOfTheProject();
      // ASSERT
      expect(checks.map((name) => steps[name].lane)).toEqual(['docs', 'docs', 'docs']);
    });

    it('push runs one fake-cli eval while all and build each run two at once, so a push pays for one eval', async () => {
      // ARRANGE
      const expected = { push: 'U5D_RUNS=1', all: 'default', build: 'default' };
      // ACT
      const steps = Object.entries(await stepsOfTheProject()).filter(([name]) => name.startsWith('fake-cli-baseline'));
      // ASSERT
      const runs = steps.flatMap(([, step]) =>
        step.runsIn.map(({ plan, args = step.args }) => [
          plan,
          args.find((arg) => arg.startsWith('U5D_RUNS=')) ?? 'default',
        ]),
      );
      expect(Object.fromEntries(runs)).toEqual(expected);
    });

    it('all keeps its dead-code, build and binary smoke steps in their phases', async () => {
      // ARRANGE
      const gateSteps = ['fallow-dead-code', 'build-bin', 'binary-smoke'];
      // ACT
      const phases = await phasesOf('all');
      // ASSERT
      expect(gateSteps.map((step) => phaseOfStep(phases, step))).toEqual([1, 2, 3]);
    });
  });
});
