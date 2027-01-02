import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const entry = resolve('../cli/src/main.ts');
const config = 'hancrafted.config.yaml';
const GOOD = '---\ntype: note\n---\n\n# Good\n';
const BAD = '# Missing frontmatter\n';
const TYPED = [
  'markdown:',
  '  frontmatter:',
  '    rules:',
  '      - ruleId: typed',
  '        fileNames: [NOTE.md]',
  '        intent: Every note says what it is',
  '        fields:',
  '          type:',
  '            presence: required',
  '',
].join('\n');
const FAULTY = 'unknown-module: {}\n';
let tree = '';

function mh(args: readonly string[], cwd = tree) {
  const child = spawnSync(process.execPath, [entry, 'markdown', ...args], { cwd, encoding: 'utf8' });
  if (child.error) throw child.error;
  return { code: child.status, stdout: child.stdout, stderr: child.stderr };
}

function folder(name: string, files: Readonly<Record<string, string>>): void {
  mkdirSync(join(tree, 'skills', name), { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(tree, 'skills', name, file), text);
}

beforeAll(() => {
  tree = mkdtempSync(join(tmpdir(), 'mh-each-'));
  mkdirSync(join(tree, 'skills'));
  folder('alpha', { [config]: TYPED, 'NOTE.md': GOOD });
  folder('beta', { [config]: TYPED, 'NOTE.md': BAD });
  folder('gamma', { 'NOTE.md': BAD });
  folder('.hidden', { [config]: TYPED, 'NOTE.md': BAD });
  writeFileSync(join(tree, 'skills', 'README.md'), BAD);
  mkdirSync(join(tree, 'plain'));
  mkdirSync(join(tree, 'plain', 'only'));
  writeFileSync(join(tree, 'plain', 'only', 'NOTE.md'), BAD);
  mkdirSync(join(tree, 'faulty', 'one'), { recursive: true });
  writeFileSync(join(tree, 'faulty', 'one', config), FAULTY);
  mkdirSync(join(tree, 'good', 'one'), { recursive: true });
  writeFileSync(join(tree, 'good', 'one', config), TYPED);
  writeFileSync(join(tree, 'good', 'one', 'NOTE.md'), GOOD);
  symlinkSync(join(tree, 'skills', 'alpha'), join(tree, 'good', 'linked'));
  mkdirSync(join(tree, 'shape', 'bare'), { recursive: true });
  writeFileSync(join(tree, 'shape', 'bare', config), TYPED);
  mkdirSync(join(tree, 'shape', 'lower'), { recursive: true });
  writeFileSync(join(tree, 'shape', 'lower', config), TYPED);
  writeFileSync(join(tree, 'shape', 'lower', 'note.md'), GOOD);
  mkdirSync(join(tree, 'shape', 'group', 'inner'), { recursive: true });
  writeFileSync(join(tree, 'shape', 'group', 'inner', config), TYPED);
  writeFileSync(join(tree, 'shape', 'group', 'inner', 'NOTE.md'), BAD);
});

afterAll(() => rmSync(tree, { recursive: true, force: true }));

describe('success cases', () => {
  describe('check --each', () => {
    it('runs every governed subfolder as its own root and exits 0 when each passes', () => {
      // ARRANGE
      const args = ['check', '--each', 'good'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(answer.code).toBe(0);
      expect(body.command).toBe('each');
      expect(body.each).toBe('good');
      expect(body.runs.map((run: { root: string }) => run.root)).toEqual(['good/linked', 'good/one']);
      expect(body.ungoverned).toEqual([]);
    });

    it('answers each folder as it would answer alone', () => {
      // ARRANGE
      const alone = mh(['check', '--root', 'skills/alpha', '--config', `skills/alpha/${config}`]);
      // ACT
      const answer = mh(['check', '--each', 'skills']);
      const first = JSON.parse(answer.stdout).runs[0];
      // ASSERT
      expect(first).toEqual({
        root: 'skills/alpha',
        config: `skills/alpha/${config}`,
        exit: 0,
        response: JSON.parse(alone.stdout),
      });
    });

    it('audits each governed subfolder', () => {
      // ARRANGE
      const args = ['audit', '--each', 'good'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(answer.code).toBe(0);
      expect(body.runs[0].response.command).toBe('audit');
    });
  });
});

describe('failure cases', () => {
  describe('check --each', () => {
    it('exits 1 when one folder has a violation, and still reports the others', () => {
      // ARRANGE
      const args = ['check', '--each', 'skills'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(answer.code).toBe(1);
      expect(body.runs.map((run: { exit: number }) => run.exit)).toEqual([0, 1]);
    });

    it('exits 2 when a folder config is rejected, and names its faults in the JSON answer and on stderr', () => {
      // ARRANGE
      const args = ['check', '--each', 'faulty'];
      // ACT
      const answer = mh(args);
      // ASSERT
      expect(answer.code).toBe(2);
      expect(answer.stderr).toMatch(/^faulty\/one\/hancrafted\.config\.yaml:1: unknown-module is no key; [^\n]*\n$/);
      expect(JSON.parse(answer.stdout).runs[0].response.result.error).toBe('CONFIG_REJECTED');
    });

    it('fails a governed folder that holds no SKILL-style file its config governs', () => {
      // ARRANGE
      const args = ['check', '--each', 'shape'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      const empty = body.runs.filter((run: { governsNothing?: true }) => run.governsNothing === true);
      // ASSERT
      expect(answer.code).toBe(1);
      expect(empty.map((run: { root: string }) => run.root)).toEqual(['shape/bare', 'shape/lower']);
    });

    it('prints one stderr line for each folder whose config governs no file', () => {
      // ARRANGE
      const args = ['check', '--each', 'shape'];
      // ACT
      const answer = mh(args);
      // ASSERT
      expect(answer.stderr).toBe(
        [
          `shape/bare: shape/bare/${config} governs no file (design-ADR 0012 §5); move or scope the config`,
          `shape/lower: shape/lower/${config} governs no file (design-ADR 0012 §5); move or scope the config`,
          '',
        ].join('\n'),
      );
    });

    it('exits 2 for a folder that does not exist', () => {
      // ARRANGE
      const args = ['check', '--each', 'nowhere'];
      // ACT
      const answer = mh(args);
      // ASSERT
      expect(answer.code).toBe(2);
      expect(answer.stdout).toBe('');
      expect(answer.stderr).toContain('nowhere');
    });

    it.each([
      ['query', ['query', 'a.md', '--each', 'skills']],
      ['assess', ['assess', 'a.md', '--each', 'skills']],
      ['an unknown command', ['nonsense', '--each', 'skills']],
      ['an unknown command over a missing folder', ['nonsense', '--each', 'nowhere']],
      ['an unknown flag', ['check', '--each', 'skills', '--nope']],
      ['a path operand', ['check', 'a.md', '--each', 'skills']],
    ])('exits 2 with usage once for %s', (_label, args) => {
      // ARRANGE
      // ACT
      const answer = mh(args);
      // ASSERT
      expect(answer.code).toBe(2);
      expect(answer.stdout).toBe('');
      expect(answer.stderr.split('usage: hancrafted markdown').length).toBe(2);
    });

    it.each([
      ['a file for the folder', ['check', '--each', 'skills/README.md']],
      ['--root', ['check', '--each', 'skills', '--root', 'skills', '--config', config]],
      ['--config', ['check', '--each', 'skills', '--config', config]],
      ['no folder', ['check', '--each']],
    ])('exits 2 with usage for %s', (_label, args) => {
      // ARRANGE
      // ACT
      const answer = mh(args);
      // ASSERT
      expect(answer.code).toBe(2);
      expect(answer.stdout).toBe('');
      expect(answer.stderr).toContain('usage: hancrafted markdown');
    });
  });
});

describe('edge cases', () => {
  describe('check --each', () => {
    it('lists a subfolder without a config as ungoverned and does not fail it', () => {
      // ARRANGE
      const args = ['check', '--each', 'skills'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(body.runs.map((run: { exit: number }) => run.exit)).toEqual([0, 1]);
      expect(body.ungoverned).toEqual(['skills/gamma']);
    });

    it('skips dot-folders and loose files', () => {
      // ARRANGE
      const args = ['check', '--each', 'skills'];
      // ACT
      const body = JSON.parse(mh(args).stdout);
      const seen = [...body.runs.map((run: { root: string }) => run.root), ...body.ungoverned];
      // ASSERT
      expect(seen).toEqual(['skills/alpha', 'skills/beta', 'skills/gamma']);
    });

    it('exits 0 with every subfolder ungoverned when none holds a config', () => {
      // ARRANGE
      const args = ['check', '--each', 'plain'];
      // ACT
      const answer = mh(args);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(answer.code).toBe(0);
      expect(body.runs).toEqual([]);
      expect(body.ungoverned).toEqual(['plain/only']);
    });

    it('does not descend into a subfolder without a config, and lists it as ungoverned', () => {
      // ARRANGE
      const args = ['check', '--each', 'shape'];
      // ACT
      const body = JSON.parse(mh(args).stdout);
      // ASSERT
      expect(body.ungoverned).toEqual(['shape/group']);
      expect(body.runs.map((run: { root: string }) => run.root)).not.toContain('shape/group/inner');
    });

    it('resolves the folder from the current directory', () => {
      // ARRANGE
      const cwd = join(tree, 'skills');
      // ACT
      const answer = mh(['check', '--each', '.'], cwd);
      const body = JSON.parse(answer.stdout);
      // ASSERT
      expect(body.runs.map((run: { root: string }) => run.root)).toEqual(['./alpha', './beta']);
    });
  });
});
