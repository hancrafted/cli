import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { filesIn, pushBranches, repository, run, toolCalls } from './support/project.ts';

interface Report {
  readonly files: readonly {
    readonly path: string;
    readonly owner: { readonly kind: string; readonly policy: string };
  }[];
  readonly scripts: Readonly<Record<string, string>>;
  readonly devDependencies: readonly string[];
  readonly commands: readonly string[];
  readonly existing: readonly { readonly where: string }[];
}

const reportIn = (out: string): Report => JSON.parse(readFileSync(join(out, 'report.json'), 'utf8')) as Report;

describe('success cases', () => {
  describe('init render', () => {
    it('writes the harness into the folder, runs none of its commands and leaves the project alone', () => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      const before = filesIn(project.folder);
      const out = join(temporaryFolder(), 'render');
      const expected = ['.oxlintrc.json', '.github/workflows/ci.yml', '.archgate/adrs/HCODE-003-comments.md'];
      // ACT
      const { status } = run(project, ['init', 'render', out]);
      // ASSERT
      expect(status).toBe(0);
      expect(Object.keys(filesIn(join(out, 'target')))).toEqual(expect.arrayContaining(expected));
      expect(filesIn(project.folder)).toEqual(before);
      expect(toolCalls(project)).toEqual([]);
    });

    it('renders hooks that git can execute and ADR rules as links', () => {
      // ARRANGE
      const project = repository();
      const out = join(temporaryFolder(), 'render');
      // ACT
      run(project, ['init', 'render', out]);
      // ASSERT
      expect(lstatSync(join(out, 'target/.husky/pre-commit')).mode & 0o111).toBe(0o111);
      expect(filesIn(join(out, 'target'))['.claude/rules/hcode-003-comments.md']).toBe(
        'link to ../../.archgate/adrs/HCODE-003-comments.md',
      );
    });

    it('reports who owns each file, and the scripts, packages and commands that a merge by hand needs', () => {
      // ARRANGE
      const project = repository({ 'eslint.config.mjs': 'export default [];\n' });
      const out = join(temporaryFolder(), 'render');
      // ACT
      run(project, ['init', 'render', out]);
      // ASSERT
      const report = reportIn(out);
      const owners = Object.fromEntries(report.files.map(({ path, owner }) => [path, owner]));
      expect(owners).toMatchObject({
        '.oxlintrc.json': { kind: 'file', policy: 'tool' },
        'CLAUDE.md': { kind: 'file', policy: 'seed' },
        'AGENTS.md': { kind: 'block', policy: 'tool' },
        '.claude/settings.json': { kind: 'json', policy: 'tool' },
        '.gitignore': { kind: 'line', policy: 'union' },
        '.claude/rules/hcode-003-comments.md': { kind: 'link', policy: 'tool' },
      });
      expect(report.scripts).toMatchObject({ verify: 'hancrafted verify all' });
      expect(report.devDependencies).toContain('oxlint');
      expect(report.commands).toContain('npx husky');
      expect(report.existing.map(({ where }) => where)).toContain('eslint.config.mjs');
    });
  });

  describe('init render --packs', () => {
    it('adds the ADRs of the named pack, which a plain render leaves out', () => {
      // ARRANGE
      const project = repository();
      const [plain, withPack] = [join(temporaryFolder(), 'render'), join(temporaryFolder(), 'render')];
      const ofPack = /^target\/\.archgate\/adrs\/HMOD-/;
      // ACT
      run(project, ['init', 'render', plain]);
      run(project, ['init', 'render', withPack, '--packs', 'hmod']);
      // ASSERT
      expect(Object.keys(filesIn(withPack))).toContainEqual(expect.stringMatching(ofPack));
      expect(Object.keys(filesIn(plain))).not.toContainEqual(expect.stringMatching(ofPack));
    });
  });
});

describe('failure cases', () => {
  describe('init render', () => {
    it('exits 2 and writes nothing when the folder is not empty', () => {
      // ARRANGE
      const project = repository();
      const out = temporaryFolder();
      writeFiles(out, { 'mine.txt': 'mine\n' });
      // ACT
      const { status, stderr } = run(project, ['init', 'render', out]);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain(out);
      expect(filesIn(out)).toEqual({ 'mine.txt': 'mine\n' });
    });
  });
});

describe('edge cases', () => {
  describe('init render', () => {
    it('renders for the default branch of the project it runs in', () => {
      // ARRANGE
      const project = repository();
      const branch = 'trunk';
      git(project.folder, 'symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${branch}`);
      const out = join(temporaryFolder(), 'render');
      // ACT
      run(project, ['init', 'render', out]);
      // ASSERT
      expect(pushBranches(readFileSync(join(out, 'target/.github/workflows/ci.yml'), 'utf8'))).toEqual([branch]);
    });
  });
});
