import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Lease, LeaseId, ProcessRequest, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { Plan, Step } from '../plan/plan.types.ts';
import { runPlan } from './run-plan.impure.ts';

const root = '/project' as AbsolutePath;

const step = (name: string, extra: Partial<Step> = {}): Step => ({
  name,
  command: name,
  args: [],
  lane: 'code',
  ...extra,
});

const testStep = (name: string): Step => step(name, { test: { suite: 'fast' } });

function handPool(cpu = 3, timeoutScale = 1): SlotPool & { events: string[] } {
  const events: string[] = [];
  return {
    events,
    async acquire(request, owner) {
      events.push(
        `acquire ${owner.label} ${request.kind === 'cpu' ? `${request.minimum}-${request.maximum}` : ''}`.trim(),
      );
      const lease: Lease = {
        id: `lease-${events.length}` as LeaseId,
        cpu,
        timeoutScale,
        environment: {},
        release: () => events.push(`release ${owner.label}`),
      };
      return lease;
    },
    snapshot: () => ({ bounded: true, capacity: cpu, holders: [], waiting: [] }),
  };
}

function setup(seed: MemorySeed = {}, pool = handPool(), where = { root, checkout: root }) {
  const ports = memoryPorts({ cores: 8, files: { '/project/package.json': '{"scripts":{}}' }, ...seed });
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool,
    ports,
    ...where,
    owner: { repo: where.checkout, worktree: where.root },
    testBudgetMilliseconds: 3_000,
  };
  const run = (plan: Plan) => runPlan(plan, context, io);
  return { ports, printed, pool, run };
}

const plan = (...phases: Step[][]): Plan => ({
  name: 'all',
  label: 'verify',
  preflight: false,
  audience: 'ci',
  priority: 'other',
  phases,
});
const hookPlan = (...phases: Step[][]): Plan => ({ ...plan(...phases), audience: 'developer' });
function reportOf(durations: readonly (readonly [string, number])[]): NonNullable<MemorySeed['respond']> {
  const report = {
    testResults: [
      {
        name: '/project/src/a.test.ts',
        assertionResults: durations.map(([fullName, duration]) => ({ fullName, duration })),
      },
    ],
  };
  return (request, files) => {
    const target = request.args.find((arg) => arg.startsWith('--outputFile.json='))?.split('=')[1] ?? '';
    files.write(target, JSON.stringify(report));
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
}

const ok = { code: 0, stdout: '', stderr: '', milliseconds: 0 };
const seeded = { '/project/package.json': '{"scripts":{}}' };
const later = (effect: () => void): Promise<typeof ok> =>
  new Promise((resolve) =>
    setTimeout(() => {
      effect();
      resolve(ok);
    }, 1),
  );

const ranCommands = (requests: readonly ProcessRequest[]): string[] => requests.map((request) => request.command);

describe('success cases', () => {
  describe('runPlan', () => {
    it('runs the phases in order and prints PASS', async () => {
      // ARRANGE
      const { ports, printed, run } = setup();
      // ACT
      const passed = await run(plan([step('a'), step('b')], [step('c')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran()).indexOf('c')).toBe(2);
      expect(printed.at(-1)).toBe('✔ verify: PASS\n');
    });

    it('runs every step under a lease it releases afterwards', async () => {
      // ARRANGE
      const { pool, run } = setup();
      // ACT
      await run(plan([step('lint')]));
      // ASSERT
      expect(pool.events).toEqual(['acquire verify:lint 1-4', 'release verify:lint']);
    });

    it('asks for the slots of the test steps of a phase before the slots of its other steps', async () => {
      // ARRANGE
      const { pool, run } = setup();
      // ACT
      await run(plan([step('lint'), testStep('unit'), step('knip'), testStep('slow')]));
      // ASSERT
      const asked = pool.events.filter((event) => event.startsWith('acquire')).map((event) => event.split(' ')[1]);
      expect(asked).toEqual(['verify:unit', 'verify:slow', 'verify:lint', 'verify:knip']);
    });

    it('gives a test step its lease cpu as the worker count and the load as a timeout scale, not as a timeout', async () => {
      // ARRANGE
      const { ports, run } = setup({}, handPool(5, 2));
      // ACT
      await run(plan([testStep('vitest')]));
      // ASSERT
      const [request] = ports.ran();
      expect(request?.args).toContain('--maxWorkers=5');
      expect(request?.args.filter((arg) => arg.startsWith('--testTimeout'))).toEqual([]);
      expect(request?.environment.HANCRAFTED_TIMEOUT_SCALE).toBe('2');
    });

    it('stretches the test budget by the timeout scale of the lease the test step had', async () => {
      // ARRANGE
      const { printed, run } = setup({ respond: reportOf([['busy machine', 8_000]]) }, handPool(3, 3));
      // ACT
      const passed = await run(plan([testStep('test')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.at(-1)).toBe('✔ verify: PASS\n');
    });

    it('passes a hook plan with a warning when a fast test ran past the budget', async () => {
      // ARRANGE
      const { printed, run } = setup({ respond: reportOf([['slow one', 9_000]]) });
      // ACT
      const passed = await run(hookPlan([testStep('test')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.join('')).toContain('9.0 s  src/a.test.ts > slow one');
      expect(printed.at(-1)).toBe('✔ verify: PASS (test budget exceeded: a warning in this plan)\n');
    });

    it('runs a step whose script package.json declares', async () => {
      // ARRANGE
      const files = { '/project/package.json': '{"scripts":{"knip":"knip"}}' };
      const { ports, run } = setup({ files });
      // ACT
      const passed = await run(plan([step('knip', { requires: { script: 'knip' } })]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual(['knip']);
    });

    it('passes a step that writes every file it declares in outputs', async () => {
      // ARRANGE
      const respond: NonNullable<MemorySeed['respond']> = (_request, files) => {
        files.write('/project/dist/app', 'binary');
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      };
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain('✔ bin (0.0s)\n');
      expect(ranCommands(ports.ran())).toEqual(['bin']);
      expect(printed.join('')).not.toContain('⚠');
    });

    it('runs a step once more with a warning when it exits 0 without a declared file, and passes when the rerun writes it', async () => {
      // ARRANGE
      let runs = 0;
      const respond: NonNullable<MemorySeed['respond']> = (_request, files) => {
        runs += 1;
        if (runs === 2) files.write('/project/dist/app', 'binary');
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      };
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'bin', 'smoke']);
      expect(printed).toContain('✔ bin (0.0s)\n⚠ outputs retry: bin exited 0 but left no dist/app; ran it once more\n');
      expect(printed.at(-1)).toBe('✔ verify: PASS (1 warning)\n');
      expect(printed.join('')).not.toContain('::warning::');
    });

    it('runs a step once more before the next phase when a sibling in its phase removes its file after it exits', async () => {
      // ARRANGE
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        if (request.command === 'bin') files.write('/project/dist/app', 'binary');
        if (request.command === 'sibling') return later(() => files.remove('/project/dist/app'));
        return ok;
      };
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] }), step('sibling')], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'sibling', 'bin', 'smoke']);
      expect(printed).toContain('✔ bin (0.0s)\n⚠ outputs retry: bin exited 0 but left no dist/app; ran it once more\n');
      expect(printed.at(-1)).toBe('✔ verify: PASS (1 warning)\n');
    });

    it('runs a step once more when its declared file is older than its start, and passes when the rerun writes it', async () => {
      // ARRANGE
      let runs = 0;
      const respond: NonNullable<MemorySeed['respond']> = (_request, files) => {
        runs += 1;
        if (runs === 2) files.write('/project/dist/app', 'new binary');
        return ok;
      };
      const { ports, printed, run } = setup({ files: { ...seeded, '/project/dist/app': 'old binary' }, respond });
      await ports.clock.sleep(60_000);
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'bin']);
      expect(printed).toContain(
        '✔ bin (0.0s)\n⚠ outputs retry: bin exited 0 but left dist/app from before it started; ran it once more\n',
      );
    });

    it('prints a GitHub Actions warning annotation for each rerun when it runs in GitHub Actions', async () => {
      // ARRANGE
      let runs = 0;
      const respond: NonNullable<MemorySeed['respond']> = (_request, files) => {
        runs += 1;
        if (runs === 2) files.write('/project/dist/app', 'binary');
        return ok;
      };
      const { printed, run } = setup({ variables: { GITHUB_ACTIONS: 'true' }, respond });
      // ACT
      await run(plan([step('bin', { outputs: ['dist/app'] })]));
      // ASSERT
      expect(printed).toContain('::warning::⚠ outputs retry: bin exited 0 but left no dist/app; ran it once more\n');
    });

    it('prints the output of a passing step that asks for it', async () => {
      // ARRANGE
      const { printed, run } = setup({
        respond: () => ({ code: 0, stdout: 'Score 80%\n', stderr: '', milliseconds: 0 }),
      });
      // ACT
      await run(plan([step('mutation', { showOutput: true })]));
      // ASSERT
      expect(printed.join('')).toContain('✔ mutation (0.0s)\nScore 80%');
    });
  });
});

describe('failure cases', () => {
  describe('runPlan', () => {
    it('skips a step whose requirement the target does not meet, and names why', async () => {
      // ARRANGE
      const { ports, printed, run } = setup();
      // ACT
      const passed = await run(plan([step('knip', { requires: { script: 'knip' } }), step('lint')]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual(['lint']);
      expect(printed).toContain('○ knip skipped (no "knip" script in package.json)\n');
    });

    it('reads a report that is not a vitest report as no report, and the plan still reaches its verdict', async () => {
      // ARRANGE
      const malformed = [
        '{"testResults":"none"}',
        '{"testResults":[{"name":"a"}]}',
        '{"testResults":[{"name":"a","assertionResults":[1]}]}',
        '{"testResults":[{"name":"a","assertionResults":[{"fullName":5}]}]}',
        '{"testResults":[{"name":"a","assertionResults":[{"fullName":"x","duration":"fast"}]}]}',
        '{}',
        'null',
        '[]',
        'not json',
      ];
      const reports = malformed.map((text) => {
        const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
          const target = request.args.find((arg) => arg.startsWith('--outputFile.json='))?.split('=')[1] ?? '';
          files.write(target, text);
          return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
        };
        return setup({ respond });
      });
      // ACT
      const actual = await Promise.all(reports.map(({ run }) => run(plan([testStep('test')]))));
      // ASSERT
      expect(actual).toEqual(malformed.map(() => true));
      for (const { printed } of reports) expect(printed.at(-1)).toBe('✔ verify: PASS\n');
    });

    it('fails, running nothing, when a tool the checkout has is missing from the root it runs in', async () => {
      // ARRANGE
      const where = { root: '/snapshot' as AbsolutePath, checkout: root };
      const files = {
        '/project/package.json': '{}',
        '/project/node_modules/.bin/oxlint': '#!/bin/sh',
        '/snapshot/package.json': '{}',
      };
      const { ports, printed, run } = setup({ files }, handPool(), where);
      // ACT
      const passed = await run(plan([step('lint', { command: 'oxlint', requires: { bin: 'oxlint' } })], [step('a')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual([]);
      expect(printed).toContain('✖ lint: oxlint is installed in /project but not found in /snapshot\n');
      expect(printed.at(-1)).toBe('✖ verify: FAIL in lint\n');
    });

    it('still skips a step whose script only the checkout has, since scripts come from the commit', async () => {
      // ARRANGE
      const where = { root: '/snapshot' as AbsolutePath, checkout: root };
      const files = { '/project/package.json': '{"scripts":{"knip":"knip"}}', '/snapshot/package.json': '{}' };
      const { ports, printed, run } = setup({ files }, handPool(), where);
      // ACT
      const passed = await run(plan([step('knip', { requires: { script: 'knip' } })]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual([]);
      expect(printed).toContain('○ knip skipped (no "knip" script in package.json)\n');
    });

    it('names the failed steps of a phase in plan order, though its test steps ask first', async () => {
      // ARRANGE
      const respond = () => ({ code: 1, stdout: '', stderr: '', milliseconds: 0 });
      const { printed, run } = setup({ respond });
      // ACT
      await run(plan([step('lint'), testStep('unit')]));
      // ASSERT
      expect(printed.at(-1)).toBe('✖ verify: FAIL in lint, unit\n');
    });

    it('stops after the first phase with a failure and names the failed steps', async () => {
      // ARRANGE
      const respond = (request: ProcessRequest) => ({
        code: request.command === 'b' ? 2 : 0,
        stdout: 'boom\n',
        stderr: '',
        milliseconds: 0,
      });
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('a'), step('b')], [step('c')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).not.toContain('c');
      expect(printed.at(-1)).toBe('✖ verify: FAIL in b\n');
      expect(printed.join('')).toContain('✖ b (0.0s)\nboom');
    });

    it('fails a step whose file a sibling removes after it exits when its rerun leaves no file, and runs no later phase', async () => {
      // ARRANGE
      let builds = 0;
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        if (request.command === 'bin' && (builds += 1) === 1) files.write('/project/dist/app', 'binary');
        if (request.command === 'sibling') return later(() => files.remove('/project/dist/app'));
        return ok;
      };
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] }), step('sibling')], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'sibling', 'bin']);
      expect(printed.join('')).toContain('bin exited 0 but left no dist/app, a file it declares in outputs\n');
      expect(printed.at(-1)).toBe('✖ verify: FAIL in bin\n');
    });

    it('fails without a third run a step that was already rerun when a sibling removes its file', async () => {
      // ARRANGE
      let builds = 0;
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        if (request.command === 'bin' && (builds += 1) === 2) files.write('/project/dist/app', 'binary');
        if (request.command === 'sibling') return later(() => files.remove('/project/dist/app'));
        return ok;
      };
      const { ports, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] }), step('sibling')], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'sibling', 'bin']);
      expect(printed.join('')).toContain(
        '✖ bin (0.0s)\nbin exited 0 but left no dist/app, a file it declares in outputs\n',
      );
      expect(printed.at(-1)).toBe('✖ verify: FAIL in bin\n');
    });

    it('prints the retry warning of a step rerun before a sibling removes its file once, not twice', async () => {
      // ARRANGE
      let builds = 0;
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        if (request.command === 'bin' && (builds += 1) === 2) files.write('/project/dist/app', 'binary');
        if (request.command === 'sibling') return later(() => files.remove('/project/dist/app'));
        return ok;
      };
      const { printed, run } = setup({ variables: { GITHUB_ACTIONS: 'true' }, respond });
      const retryLine = '⚠ outputs retry: bin exited 0 but left no dist/app; ran it once more';
      const once = 1;
      // ACT
      await run(plan([step('bin', { outputs: ['dist/app'] }), step('sibling')], [step('smoke')]));
      // ASSERT
      expect(printed.join('').split(`::warning::${retryLine}`).length - 1).toBe(once);
      expect(printed.join('').split(`\n${retryLine}`).length - 1).toBe(once);
    });

    it('fails a step that exits 0 twice over a declared file older than its start, naming the file', async () => {
      // ARRANGE
      const { ports, printed, run } = setup({ files: { ...seeded, '/project/dist/app': 'old binary' } });
      await ports.clock.sleep(60_000);
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'bin']);
      expect(printed.join('')).toContain(
        'bin exited 0 but left dist/app from before it started, a file it declares in outputs\n',
      );
    });

    it('fails a step whose declared output is a directory, saying it is not a file', async () => {
      // ARRANGE
      const { printed, run } = setup({ directories: ['/project/dist/app'] });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })]));
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.join('')).toContain('dist/app is a directory, not a file\n');
    });

    it('fails a step that exits non-zero with declared outputs once, without a rerun or an outputs warning', async () => {
      // ARRANGE
      const { ports, printed, run } = setup({ respond: () => ({ ...ok, code: 2 }) });
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual(['bin']);
      expect(printed.join('')).not.toContain('outputs');
    });

    it('fails a step that exits 0 twice without a file it declares it writes, and runs no later phase', async () => {
      // ARRANGE
      const { ports, printed, run } = setup();
      // ACT
      const passed = await run(plan([step('bin', { outputs: ['dist/app'] })], [step('smoke')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(ranCommands(ports.ran())).toEqual(['bin', 'bin']);
      expect(printed.join('')).toContain(
        '✖ bin (0.0s)\n⚠ outputs retry: bin exited 0 but left no dist/app; ran it once more\n' +
          'bin exited 0 but left no dist/app, a file it declares in outputs\n',
      );
      expect(printed.at(-1)).toBe('✖ verify: FAIL in bin\n');
    });

    it('turns a spawn error into a failed step and still releases the lease', async () => {
      // ARRANGE
      const respond = () => {
        throw new Error('spawn nope ENOENT');
      };
      const { pool, printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan([step('nope')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.join('')).toContain('spawn nope ENOENT');
      expect(pool.events.at(-1)).toBe('release verify:nope');
    });

    it('fails the plan when a fast test ran past the budget, though every step passed', async () => {
      // ARRANGE
      const { printed, run } = setup({ respond: reportOf([['slow one', 9_000]]) });
      // ACT
      const passed = await run(plan([testStep('test')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.join('')).toContain('9.0 s  src/a.test.ts > slow one');
      expect(printed.at(-1)).toBe('✖ verify: FAIL in the test budget\n');
    });

    it('still fails a test that ran past the budget stretched by the load of its lease', async () => {
      // ARRANGE
      const { printed, run } = setup({ respond: reportOf([['slow one', 9_500]]) }, handPool(3, 3));
      // ACT
      const passed = await run(plan([testStep('test')]));
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.join('')).toContain('ran past the 9 s budget (stretched by 3 for load)');
    });
  });
});

describe('edge cases', () => {
  describe('runPlan', () => {
    it('escapes a percent sign in a GitHub Actions warning annotation', async () => {
      // ARRANGE
      let runs = 0;
      const respond: NonNullable<MemorySeed['respond']> = (_request, files) => {
        runs += 1;
        if (runs === 2) files.write('/project/dist/100%app', 'binary');
        return ok;
      };
      const { printed, run } = setup({ variables: { GITHUB_ACTIONS: 'true' }, respond });
      const escaped = '::warning::⚠ outputs retry: bin exited 0 but left no dist/100%25app; ran it once more\n';
      // ACT
      await run(plan([step('bin', { outputs: ['dist/100%app'] })]));
      // ASSERT
      expect(printed).toContain(escaped);
    });

    it('warns and never fails a developer plan on a budget breach, whatever CI says', async () => {
      // ARRANGE
      const respond = reportOf([['slow one', 9_000]]);
      const runs = ['1', 'false', '0'].map((CI) => setup({ respond, variables: { CI } }));
      // ACT
      const actual = await Promise.all(runs.map(({ run }) => run(hookPlan([testStep('test')]))));
      // ASSERT
      expect(actual).toEqual([true, true, true]);
    });

    it('keeps the timeout scale of the lease for a developer plan under CI', async () => {
      // ARRANGE
      const loadScale = '2';
      const { ports, run } = setup({ variables: { CI: '1' } }, handPool(5, 2));
      // ACT
      await run(hookPlan([testStep('vitest')]));
      // ASSERT
      expect(ports.ran()[0]?.environment.HANCRAFTED_TIMEOUT_SCALE).toBe(loadScale);
    });

    it('runs a CI plan at timeout scale 1 under CI, whatever load its lease measured', async () => {
      // ARRANGE
      const unstretched = '1';
      const { ports, run } = setup({ variables: { CI: '1' } }, handPool(5, 3));
      // ACT
      await run(plan([testStep('vitest')]));
      // ASSERT
      expect(ports.ran()[0]?.environment.HANCRAFTED_TIMEOUT_SCALE).toBe(unstretched);
    });

    it('starts every step of a phase before any of them finishes', async () => {
      // ARRANGE
      const { pool, run } = setup();
      // ACT
      await run(plan([step('a'), step('b'), step('c')]));
      // ASSERT
      expect(pool.events.slice(0, 3)).toEqual(['acquire verify:a 1-4', 'acquire verify:b 1-4', 'acquire verify:c 1-4']);
    });

    it('skips a script step when package.json is not JSON', async () => {
      // ARRANGE
      const files = { '/project/package.json': '{"scripts":' };
      const { ports, run } = setup({ files });
      // ACT
      const passed = await run(plan([step('knip', { requires: { script: 'knip' } })]));
      // ASSERT
      expect(passed).toBe(true);
      expect(ranCommands(ports.ran())).toEqual([]);
    });

    it('passes an empty plan', async () => {
      // ARRANGE
      const { printed, run } = setup();
      // ACT
      const passed = await run(plan());
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toEqual(['✔ verify: PASS\n']);
    });

    it('counts a bin requirement met when the tool sits in node_modules/.bin', async () => {
      // ARRANGE
      const files = { '/project/package.json': '{}', '/project/node_modules/.bin/oxlint': '#!/bin/sh' };
      const { ports, run } = setup({ files });
      // ACT
      await run(plan([step('lint', { command: 'oxlint', requires: { bin: 'oxlint' } })]));
      // ASSERT
      expect(ranCommands(ports.ran())).toEqual(['oxlint']);
    });
  });
});
