import type { AssetId, InterruptSignal } from '@hancrafted/kernel';
import { readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cwd, startEachTestFromCurrent, status } from './testing/case-repository.impure.ts';
import { commitAll, read, snapshot, write } from './testing/project-files.impure.ts';
import { digestOf, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { CURRENT } from './testing/shipped-assets.impure.ts';
import { runUpdate } from './testing/update-run.impure.ts';
import type { Answer } from './testing/update-run.types.ts';

startEachTestFromCurrent();

describe('success cases', () => {
  describe('the docs check the drive skill extends', () => {
    it('ships check:docs with the learnings check the drive setup appends, so update keeps it', async () => {
      // ARRANGE
      const learnings =
        'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
        '--config .agents/skills/learnings/markdown-harness.config.yaml && ' +
        'node .agents/skills/learnings/scripts/learnings.ts check';
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      const scripts = (JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> }).scripts;
      expect(scripts['check:docs'].endsWith(` && ${learnings}`)).toBe(true);
      expect(outcome.code).toBe('succeeded');
    });

    it('reads a script an older init recorded before the drive setup appended to it as ours, and replaces it', async () => {
      // ARRANGE
      const learnings =
        'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
        '--config .agents/skills/learnings/markdown-harness.config.yaml && ' +
        'node .agents/skills/learnings/scripts/learnings.ts check';
      const older = 'hancrafted markdown check';
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      write(
        cwd,
        'package.json',
        `${JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, 'check:docs': `${older} && ${learnings}` } }, null, 2)}\n`,
      );
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/scripts/check:docs'] = { policy: 'tool', digest: digestOf(JSON.stringify(older)) };
      });
      commitAll(cwd, 'an init from before check:docs shipped the learnings check');
      // ACT
      const outcome = await runUpdate(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('replace json:package.json#/scripts/check:docs');
      expect(again.code).toBe('succeeded');
    });

    it('still refuses a script the user changed after the drive setup appended to it', async () => {
      // ARRANGE
      const older = 'hancrafted markdown check';
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      write(
        cwd,
        'package.json',
        `${JSON.stringify({ ...manifest, scripts: { ...manifest.scripts, 'check:docs': `${older} && my-check` } }, null, 2)}\n`,
      );
      rewriteManifest(cwd, (parts) => {
        parts['json:package.json#/scripts/check:docs'] = { policy: 'tool', digest: digestOf(JSON.stringify(older)) };
      });
      commitAll(cwd, 'the user adds a check');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain('conflict edited json:package.json#/scripts/check:docs');
    });
  });

  describe('setup choices', () => {
    it('retires the files of an integration the user dropped from harness.config.json', async () => {
      // ARRANGE
      const workflow = '.github/workflows/security.yml';
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => id !== 'trivy');
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(snapshot(cwd)[workflow]).toBeUndefined();
    });

    it('delivers the EVL pack ADRs, links and domain when the user adds evl to adrPacks', async () => {
      // ARRANGE
      const adr = 'EVL-004-grader-contracts';
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { adrPacks: string[] };
      config.adrPacks = [...config.adrPacks, 'evl'];
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, `.archgate/adrs/${adr}.md`)).toBe(CURRENT.text(`packages/adr/packs/adrs/${adr}.md` as AssetId));
      expect(readlinkSync(join(cwd, `.claude/rules/${adr.toLowerCase()}.md`))).toContain(`${adr}.md`);
      const domains = (JSON.parse(read(cwd, '.archgate/config.json')) as { domains: Record<string, string> }).domains;
      expect(domains['harness-eval']).toBe('EVL');
      expect((await runUpdate(cwd, ['--check'])).code).toBe('succeeded');
    });
  });

  describe('ciBinary', () => {
    const CI = '.github/workflows/ci.yml';

    const declare = (ciBinary: unknown): void => {
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      write(cwd, 'harness.config.json', `${JSON.stringify({ ...config, ciBinary }, null, 2)}\n`);
      commitAll(cwd);
    };

    it('replaces the tool-owned ci.yml with the build-from-source workflow, then converges', async () => {
      // ARRANGE
      const before = read(cwd, CI);
      declare({ command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' });
      // ACT
      const check = await runUpdate(cwd, ['--check']);
      const first = await runUpdate(cwd);
      commitAll(cwd);
      const second = await runUpdate(cwd);
      const checkAfter = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(before).toContain('releases/download');
      expect(check.code).toBe('answeredNo');
      expect(first.code).toBe('succeeded');
      expect(read(cwd, CI)).toContain('oven-sh/setup-bun@');
      expect(read(cwd, CI)).not.toContain('releases/download');
      expect(second.code).toBe('succeeded');
      expect(second.writes).toEqual([]);
      expect(checkAfter.code).toBe('succeeded');
    });

    it('goes back to the release download when ciBinary is removed', async () => {
      // ARRANGE
      declare({ command: 'npm run b', path: 'dist/tool' });
      await runUpdate(cwd);
      commitAll(cwd);
      declare(undefined);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, CI)).toContain('releases/download');
      expect(read(cwd, CI)).not.toContain('setup-bun');
    });
  });

  describe('tracker labels', () => {
    const labelsRecord = (): unknown =>
      (JSON.parse(read(cwd, '.hancrafted/manifest.json')) as { labels?: unknown }).labels;

    const ghCalls = (outcome: Answer): number => outcome.foreign.filter(({ command }) => command === 'gh').length;

    it('records the labels as not created when gh fails, warns under --check, and retries on a later update', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      // ACT
      const failed = await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
      const check = await runUpdate(cwd, ['--check'], { failing: 'gh' });
      const retried = await runUpdate(cwd);
      commitAll(cwd);
      const settled = await runUpdate(cwd);
      // ASSERT
      expect(failed.code).toBe('succeeded');
      expect(failed.out).toContain('warning: Could not create the issue-tracker labels');
      expect(check.code).toBe('succeeded');
      expect(check.out).toContain('warning: the tracker labels are not created yet');
      expect(ghCalls(check)).toBe(0);
      expect(retried.code).toBe('succeeded');
      expect(ghCalls(retried)).toBeGreaterThan(0);
      expect(labelsRecord()).toMatch(/^sha256:/);
      expect(settled.out).toContain('already at 9.9.9');
      expect(settled.foreign).toEqual([]);
    });

    it('keeps retrying while gh fails and writes nothing', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
      // ACT
      const again = await runUpdate(cwd, [], { failing: 'gh' });
      // ASSERT
      expect(again.code).toBe('succeeded');
      expect(ghCalls(again)).toBeGreaterThan(0);
      expect(again.writes).toEqual([]);
      expect(status()).toBe('');
    });

    const pendingLabels = async (): Promise<void> => {
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      await runUpdate(cwd, [], { failing: 'gh' });
      commitAll(cwd);
    };

    it('does not retry the labels on a dirty tree, writes nothing and says why', async () => {
      // ARRANGE
      await pendingLabels();
      write(cwd, 'notes.txt', 'work in progress\n');
      const before = read(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(ghCalls(outcome)).toBe(0);
      expect(outcome.writes).toEqual([]);
      expect(outcome.out).toContain('the tracker labels were not retried: the working tree has uncommitted changes');
      expect(read(cwd, '.hancrafted/manifest.json')).toBe(before);
    });

    it('puts the manifest back when a signal lands while the retried labels are recorded', async () => {
      // ARRANGE
      await pendingLabels();
      const before = read(cwd, '.hancrafted/manifest.json');
      const signalAtManifest = (path: string, fire: (signal: InterruptSignal) => void): void => {
        if (path.endsWith('.hancrafted/manifest.json')) fire('SIGINT');
      };
      // ACT
      const outcome = await runUpdate(cwd, [], { onWrite: signalAtManifest });
      // ASSERT
      expect(outcome.code).toBe('interrupted');
      expect(read(cwd, '.hancrafted/manifest.json')).toBe(before);
      expect(status()).toBe('');
    });

    it('ensures the labels when the manifest records none, once', async () => {
      // ARRANGE
      rewriteManifest(cwd, () => undefined, true);
      commitAll(cwd, 'a manifest from before the label digest');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('effect labels ensure (gh)');
      expect(outcome.foreign.some(({ command, args }) => command === 'gh' && args[0] === 'label')).toBe(true);
      expect(again.out).toContain('already at 9.9.9');
      expect(again.foreign).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('an invalid ciBinary', () => {
    it.each([
      ['a path through ..', { command: 'npm run b', path: '../outside' }],
      ['a path holding an expression', { command: 'npm run b', path: 'dist/${{ env.X }}' }],
      ['a path with a glob character', { command: 'npm run b', path: 'dist/*' }],
      ['a path ending in a dot', { command: 'npm run b', path: 'dist/.' }],
      ['a command holding an expression', { command: 'echo ${{ github.head_ref }}', path: 'dist/tool' }],
    ])('stops with exit 2 naming the key and writes nothing for %s', async (_what, escaping) => {
      // ARRANGE
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      write(cwd, 'harness.config.json', `${JSON.stringify({ ...config, ciBinary: escaping }, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toContain('"ciBinary"');
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a JSON value the user changed to another type', () => {
    const reshape = (path: string, change: (document: Record<string, unknown>) => void): void => {
      const document = JSON.parse(read(cwd, path)) as Record<string, unknown>;
      change(document);
      write(cwd, path, `${JSON.stringify(document, null, 2)}\n`);
      commitAll(cwd, 'the user reshapes a value');
    };

    it.each([
      ['package.json', 'engines', (document: Record<string, unknown>) => void (document.engines = 'node >= 18')],
      [
        '.claude/settings.json',
        'permissions',
        (document: Record<string, unknown>) => void (document.permissions = 'ask'),
      ],
      [
        '.claude/settings.json',
        'permissions.allow',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = 'Bash(make *)'),
      ],
      [
        '.claude/settings.json',
        'permissions.allow',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = { mine: 1 }),
      ],
    ])('keeps %s %s as the user wrote it, with and without --force', async (path, _, change) => {
      // ARRANGE
      reshape(path, change);
      const before = snapshot(cwd);
      // ACT
      await runUpdate(cwd);
      const plain = snapshot(cwd);
      await runUpdate(cwd, ['--force']);
      // ASSERT
      expect({ plain, forced: snapshot(cwd) }).toEqual({ plain: before, forced: before });
    });

    it.each([
      [
        'package.json',
        'json:package.json#/engines/',
        (document: Record<string, unknown>) => void (document.engines = 'node >= 18'),
      ],
      [
        '.claude/settings.json',
        'jsonItem:.claude/settings.json#/permissions/allow=',
        (document: Record<string, unknown>) =>
          void ((document.permissions as Record<string, unknown>).allow = 'Bash(make *)'),
      ],
    ])('keeps a value in %s whose parts the manifest never recorded, under --force', async (path, recorded, change) => {
      // ARRANGE
      rewriteManifest(cwd, (parts) => {
        for (const key of Object.keys(parts)) if (key.startsWith(recorded)) delete parts[key];
      });
      reshape(path, change);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      [[], 'plain'],
      [['--force'], 'bare force'],
      [['--force=package.json'], 'named force'],
      [['--check'], 'check'],
    ])(
      'refuses package.json engines as a string as conflict reshaped, naming the file and the value (%j, %s)',
      async (argv) => {
        // ARRANGE
        reshape('package.json', (document) => void (document.engines = 'node >= 18'));
        const before = snapshot(cwd);
        const conflict = 'conflict reshaped json:package.json#/engines/node';
        const shown =
          'package.json: /engines holds "node >= 18", not an object; update writes below it only into an object';
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe('answeredNo');
        expect(outcome.out).toContain(conflict);
        expect(outcome.out).toContain(shown);
        expect(snapshot(cwd)).toEqual(before);
      },
    );

    it('refuses a permissions allow-list turned into a string under --force=<path>, naming the value', async () => {
      // ARRANGE
      reshape('.claude/settings.json', (document) => {
        (document.permissions as Record<string, unknown>).allow = 'Bash(make *)';
      });
      const before = snapshot(cwd);
      const shown =
        '.claude/settings.json: /permissions/allow holds "Bash(make *)", not a list; update adds items only to a list';
      const refusal = /no --force takes a value of another type or a file that is not JSON\. Edit it back first;/;
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.claude/settings.json']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^conflict reshaped jsonItem:\.claude\/settings\.json#\/permissions\/allow=/m);
      expect(outcome.out).toContain(shown);
      expect(outcome.err).toMatch(refusal);
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      ['[]\n', 'package.json: the root holds [], not an object; update writes below it only into an object'],
      ['"mine"\n', 'package.json: the root holds "mine", not an object; update writes below it only into an object'],
      ['null\n', 'package.json: the root holds null, not an object; update writes below it only into an object'],
      ['5\n', 'package.json: the root holds 5, not an object; update writes below it only into an object'],
      ['{ "name": \n', 'package.json is not valid JSON; update writes into it only once it parses'],
    ])('refuses a package.json of %j as conflict reshaped in every mode', async (text, shown) => {
      // ARRANGE
      write(cwd, 'package.json', text);
      commitAll(cwd, 'the user rewrites package.json');
      const before = snapshot(cwd);
      const modes = [[], ['--force'], ['--force=package.json'], ['--check']];
      // ACT
      const outcomes = [];
      for (const argv of modes) outcomes.push(await runUpdate(cwd, argv));
      // ASSERT
      for (const outcome of outcomes) {
        expect(outcome.code).toBe('answeredNo');
        expect(outcome.out).toMatch(/^conflict reshaped json:package\.json#\/engines\/node$/m);
        expect(outcome.out).not.toMatch(/^conflict (?!reshaped)/m);
        expect(outcome.out).toContain(shown);
        expect(outcome.foreign).toEqual([]);
      }
      expect(snapshot(cwd)).toEqual(before);
    });

    it('refuses a skills-lock.json that is not valid JSON as conflict reshaped under --force', async () => {
      // ARRANGE
      write(cwd, 'skills-lock.json', '{ "skills": \n');
      commitAll(cwd, 'the user breaks skills-lock.json');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^conflict reshaped skill:cleanup$/m);
      expect(outcome.out).toContain('skills-lock.json is not valid JSON; update writes into it only once it parses');
      expect(snapshot(cwd)).toEqual(before);
    });

    it.each([
      ['.claude/settings.json', /^conflict reshaped json(Item)?:\.claude\/settings\.json#/m],
      ['skills-lock.json', /^conflict reshaped skill:cleanup$/m],
    ])('refuses a %s of null as conflict reshaped in every mode', async (path, conflict) => {
      // ARRANGE
      write(cwd, path, 'null\n');
      commitAll(cwd, `the user empties ${path}`);
      const before = snapshot(cwd);
      const shown = `${path}: the root holds null, not an object; update writes below it only into an object`;
      const modes = [[], ['--force'], [`--force=${path}`], ['--check']];
      // ACT
      const outcomes = [];
      for (const argv of modes) outcomes.push(await runUpdate(cwd, argv));
      // ASSERT
      for (const outcome of outcomes) {
        expect(outcome.code).toBe('answeredNo');
        expect(outcome.out).toMatch(conflict);
        expect(outcome.out).toContain(shown);
      }
      expect(snapshot(cwd)).toEqual(before);
    });

    it('holds a package.json of null under --keep=package.json and exits 0', async () => {
      // ARRANGE
      const held = 'null\n';
      write(cwd, 'package.json', held);
      commitAll(cwd, 'the user empties package.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toMatch(/^conflict /m);
      expect(read(cwd, 'package.json')).toBe(held);
    });

    it('takes no reshaped value once --keep holds the file', async () => {
      // ARRANGE
      reshape('package.json', (document) => void (document.engines = 'node >= 18'));
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toMatch(/^conflict /m);
      expect(JSON.parse(read(cwd, 'package.json')).engines).toBe('node >= 18');
    });
  });
});

describe('edge cases', () => {
  describe('the command line', () => {
    it('prints help and exits 0', async () => {
      // ARRANGE
      const usage = 'usage: hancrafted update';
      // ACT
      const outcome = await runUpdate(cwd, ['--help']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(usage);
    });

    it.each([['--nope'], ['--check', '--keep=.oxlintrc.json'], ['--check', '--force'], ['--keep'], ['--force=']])(
      'exits 2 on %s',
      async (...argv) => {
        // ARRANGE
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe('invalidCall');
        expect(snapshot(cwd)).toEqual(before);
      },
    );
  });
});
