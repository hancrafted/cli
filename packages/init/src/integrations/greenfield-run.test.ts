import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { sourceTreeRoot } from '@hancrafted/host';
import type { ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { Answers } from '../plan/plan.types.ts';
import {
  calls,
  cwd,
  FULL,
  has,
  npmInstall,
  read,
  readPkg,
  run,
  startEachTestInEmptyFolder,
} from './testing/greenfield-project.impure.ts';
import { VITEST_RANGE } from './vitest.pure.ts';

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('run — materialized files', () => {
    it('writes each tool-owned config with the chosen sub-options injected', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const oxlintConfig = JSON.parse(read('.oxlintrc.json'));
      expect(oxlintConfig.rules.complexity).toEqual(['error', { max: 7 }]);
      expect(oxlintConfig.rules['max-lines-per-function']).toEqual(['error', { max: 30 }]);

      const oxfmtConfig = JSON.parse(read('.oxfmtrc.json'));
      expect(oxfmtConfig.printWidth).toBe(120);
      expect(oxfmtConfig.sortImports).toBeDefined();

      expect(read('vitest.config.ts')).toContain("provider: 'v8'");
      expect(read('.husky/pre-commit')).toBe(
        `# harness:begin checks\nhancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac\nhancrafted_marker="$(git rev-parse --path-format=absolute --git-path hancrafted/skipped/pre-commit 2>/dev/null)" || hancrafted_marker=\nif command -v hancrafted >/dev/null 2>&1; then\n  hancrafted verify commit --from-hook || exit $?\n  [ -z "$hancrafted_marker" ] || rm -f "$hancrafted_marker" 2>/dev/null || :\nelse\n  echo "hancrafted is not installed, so this hook skips: hancrafted verify commit --from-hook" >&2\n  if [ -n "$hancrafted_marker" ] && [ ! -f "$hancrafted_marker" ]; then\n    hancrafted_head="$(git rev-parse --verify --quiet HEAD)" || hancrafted_head=\n    { mkdir -p "$(dirname "$hancrafted_marker")" && printf 'hook=%s\\ntool=%s\\ncommand=%s\\nskipped_at=%s\\nhead=%s\\n' 'pre-commit' 'hancrafted' 'hancrafted verify commit --from-hook' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$hancrafted_head" > "$hancrafted_marker"; } 2>/dev/null || :\n  fi\nfi\n# harness:end checks\n`,
      );
      expect(read('.husky/pre-push')).toBe(
        `# harness:begin checks\nhancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac\nhancrafted_marker="$(git rev-parse --path-format=absolute --git-path hancrafted/skipped/pre-push 2>/dev/null)" || hancrafted_marker=\nif command -v hancrafted >/dev/null 2>&1; then\n  hancrafted verify push --from-hook || exit $?\n  [ -z "$hancrafted_marker" ] || rm -f "$hancrafted_marker" 2>/dev/null || :\nelse\n  echo "hancrafted is not installed, so this hook skips: hancrafted verify push --from-hook" >&2\n  if [ -n "$hancrafted_marker" ] && [ ! -f "$hancrafted_marker" ]; then\n    hancrafted_head="$(git rev-parse --verify --quiet '@{push}')" || hancrafted_head=\n    { mkdir -p "$(dirname "$hancrafted_marker")" && printf 'hook=%s\\ntool=%s\\ncommand=%s\\nskipped_at=%s\\nhead=%s\\n' 'pre-push' 'hancrafted' 'hancrafted verify push --from-hook' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$hancrafted_head" > "$hancrafted_marker"; } 2>/dev/null || :\n  fi\nfi\n# harness:end checks\n`,
      );
      expect(has('.husky/commit-msg')).toBe(false);
      expect(has('tsconfig.json')).toBe(true);
      expect(read('.gitignore')).toContain('node_modules/');
      expect(read('.gitignore')).toContain('.env');
      expect(read('.gitignore')).toContain('coverage/');
    });
  });

  describe('run — cross-Integration composition', () => {
    it('calls the verify subcommand from the scripts and the hooks, with no verify source in the Target', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const { scripts } = readPkg();
      expect(scripts.verify).toBe('hancrafted verify all');
      expect(scripts['verify:quick']).toBe('hancrafted verify quick');
      expect(scripts['verify:commit']).toBe('hancrafted verify commit');
      expect(scripts['verify:push']).toBe('hancrafted verify push');
      expect(npmInstall()?.args.some((arg) => arg.includes('typescript-ai-harness'))).toBe(false);
      expect(has('tools/verify')).toBe(false);
    });

    it('keeps user lines in a hook and refreshes only the managed block on a second run', async () => {
      // ARRANGE
      const answers = { integrations: ['husky', 'oxlint'], husky: { hooks: ['pre-commit'] } } satisfies Answers;
      await run(answers, {});
      const first = read('.husky/pre-commit');
      writeFileSync(join(cwd, '.husky/pre-commit'), `echo mine\n${first}echo also mine\n`);
      // ACT
      await run(answers);
      // ASSERT
      expect(read('.husky/pre-commit')).toBe(`echo mine\n${first}echo also mine\n`);
    });

    it('falls back to lint-staged at pre-commit and writes no pre-push block when verify is not selected', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['husky', 'oxlint'], husky: { hooks: ['pre-commit', 'pre-push'] } }, {});
      // ASSERT
      const actual = read('.husky/pre-commit');
      expect(actual).toBe(
        `# harness:begin checks\nhancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac\nhancrafted_marker="$(git rev-parse --path-format=absolute --git-path hancrafted/skipped/pre-commit 2>/dev/null)" || hancrafted_marker=\nif [ -x node_modules/.bin/lint-staged ]; then\n  node_modules/.bin/lint-staged || exit $?\n  [ -z "$hancrafted_marker" ] || rm -f "$hancrafted_marker" 2>/dev/null || :\nelse\n  echo "lint-staged is not installed, so this hook skips: node_modules/.bin/lint-staged" >&2\n  if [ -n "$hancrafted_marker" ] && [ ! -f "$hancrafted_marker" ]; then\n    hancrafted_head="$(git rev-parse --verify --quiet HEAD)" || hancrafted_head=\n    { mkdir -p "$(dirname "$hancrafted_marker")" && printf 'hook=%s\\ntool=%s\\ncommand=%s\\nskipped_at=%s\\nhead=%s\\n' 'pre-commit' 'lint-staged' 'node_modules/.bin/lint-staged' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$hancrafted_head" > "$hancrafted_marker"; } 2>/dev/null || :\n  fi\nfi\n# harness:end checks\n`,
      );
      expect(has('.husky/pre-push')).toBe(false);
      expect(readPkg().scripts.verify).toBeUndefined();
    });

    it('ships lint-staged, its config and its pre-commit fallback when oxlint or oxfmt gives it a task', async () => {
      // ARRANGE
      const config =
        '{\n  "*.ts": ["oxlint --fix --no-error-on-unmatched-pattern", "oxfmt --write --no-error-on-unmatched-pattern"],\n  "*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]\n}\n';
      // ACT
      await run({ integrations: ['husky', 'oxlint', 'oxfmt'], husky: { hooks: ['pre-commit'] } }, {});
      // ASSERT
      expect(read('.lintstagedrc.json')).toBe(config);
      expect(npmInstall()?.args).toContain('lint-staged');
      expect(read('.husky/pre-commit')).toContain('node_modules/.bin/lint-staged');
    });

    it('lint-staged runs oxfmt and non-type-aware oxlint only', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const staged = JSON.stringify(JSON.parse(read('.lintstagedrc.json')));
      expect(staged).toContain('oxlint --fix --no-error-on-unmatched-pattern');
      expect(staged).toContain('oxfmt --write');
      expect(staged).not.toContain('--type-aware');
    });
  });

  describe('run — knip integration', () => {
    it('expects lint-staged as a dependency only when husky ships it', async () => {
      // ARRANGE
      const hooks = { hooks: ['pre-commit'] } satisfies Answers['husky'];
      // ACT
      await run({ integrations: ['knip', 'husky', 'oxlint'], husky: hooks }, {});
      // ASSERT
      expect(JSON.parse(read('knip.json')).ignoreDependencies).toContain('lint-staged');
    });

    it('installs knip, writes knip.json, adds the script, ', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const actual = npmInstall()?.args;
      expect(actual).toContain('knip');
      expect(readPkg().scripts.knip).toBe('knip');
      const config = JSON.parse(read('knip.json'));
      expect(config.entry).toEqual(['.archgate/adrs/*.rules.ts', 'vitest.slow.config.ts', 'vitest.build.config.ts']);
      expect(config.project).toContain('.archgate/**/*.ts');
      expect(config.ignoreExportsUsedInFile).toBe(true);
    });

    it('omits the archgate entry point when archgate is not selected', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['knip'] }, {});
      // ASSERT
      const config = JSON.parse(read('knip.json'));
      expect(config.entry).toBeUndefined();
      expect(config.project).toEqual(['src/**/*.ts', '*.ts']);
    });
  });

  describe('run — fallow integration', () => {
    it('installs fallow, writes its config, ignores its cache, ', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const actual = npmInstall()?.args;
      expect(actual).toContain('fallow@3.51.0');
      expect(readPkg().scripts.boundaries).toBe('fallow dead-code');
      expect(read('.gitignore')).toContain('.fallow/');
      const config = JSON.parse(read('.fallowrc.json'));
      expect(config.boundaries.coverage.requireAllFiles).toBe(true);
      expect(config.rules['boundary-violation']).toBe('error');
      expect(has('harness-hmod.rulepack.json')).toBe(false);
    });

    it('adds the HMOD rule pack and the classifier pass when the hmod pack is selected', async () => {
      // ARRANGE
      // ACT
      await run({ ...FULL, archgate: { packs: ['hmod'] } }, {});
      // ASSERT
      const actual = readPkg().scripts.boundaries;
      expect(actual).toBe('fallow dead-code && fallow dead-code --config .fallowrc.classifiers.json');
      expect(JSON.parse(read('.fallowrc.json')).rulePacks).toEqual(['./harness-hmod.rulepack.json']);
      expect(has('.fallowrc.classifiers.json')).toBe(true);
    });
  });

  describe('run — trivy integration', () => {
    it('ships the security workflow as a CI-only scan (no dep, no script, not in verify)', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const workflow = read('.github/workflows/security.yml');
      expect(workflow).toContain('aquasecurity/trivy-action');
      expect(workflow).toContain('scan-type: fs');
      expect(npmInstall()?.args).not.toContain('trivy');
      expect(readPkg().scripts.trivy).toBeUndefined();
      expect(JSON.stringify(readPkg().scripts)).not.toContain('trivy');
    });
  });

  describe('run — oxlint rule injection', () => {
    it('injects only the selected clean-code rules', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['oxlint'], oxlint: { rules: ['complexity', 'max-depth'] } }, {});
      // ASSERT
      const { rules } = JSON.parse(read('.oxlintrc.json'));
      expect(rules.complexity).toEqual(['error', { max: 7 }]);
      expect(rules['max-depth']).toEqual(['error', { max: 3 }]);
      expect(rules['max-params']).toBeUndefined();
      expect(rules['max-lines-per-function']).toBeUndefined();
    });
  });

  describe('run — every tool config excludes agent and worktree folders', () => {
    it.each(['.agents/**', '.claude/**', '.worktrees/**'])('excludes %s', async (glob) => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const actual = JSON.parse(read('.oxlintrc.json')).ignorePatterns;
      expect(actual).toContain(glob);
      expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).toContain(glob);
      expect(read('vitest.config.ts')).toContain(`'${glob}'`);
    });

    it('gives knip only the ignores that match something, so knip prints no configuration hints', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const config = JSON.parse(read('knip.json'));
      expect(config.ignore).toEqual(['.agents/**']);
      expect(config.ignoreDependencies).not.toContain('yaml');
    });

    it('tells knip that the hancrafted binary the scripts call is installed outside the project', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const actual = JSON.parse(read('knip.json')).ignoreBinaries;
      expect(actual).toEqual(['hancrafted']);
    });
  });

  describe('run — archgate harness ADR bundle', () => {
    const CORE = ['HADR-001-adr-content', 'HCODE-003-comments', 'HDEP-002-version-ranges', 'HTEST-002-test-shape'];

    it('installs the core pack, the manifest and rules.d.ts, and no optional pack by default', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      for (const stem of CORE) {
        expect(has(`.archgate/adrs/${stem}.md`)).toBe(true);
        expect(has(`.archgate/adrs/${stem}.rules.ts`)).toBe(true);
        expect(has(`.archgate/adrs/${stem}.rules.test.ts`)).toBe(true);
      }
      expect(has('.archgate/adrs/HDEP-001-dependency-admission-bar.md')).toBe(true);
      expect(has('.archgate/adrs/HDEP-001-dependency-admission-bar.rules.ts')).toBe(false);
      expect(has('.archgate/rules.d.ts')).toBe(true);
      expect(has('.archgate/harness-bundle.json')).toBe(false);
      expect(readdirSync(join(cwd, '.archgate/adrs')).some((f) => f.startsWith('HMOD-'))).toBe(false);
      expect(calls.some((c) => `${c.command} ${c.args.join(' ')}`.includes('archgate init'))).toBe(false);
    });

    it('registers the core H* domains and the detected base branch in .archgate/config.json', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const actual = JSON.parse(read('.archgate/config.json'));
      expect(actual).toEqual({
        domains: { 'harness-adr': 'HADR', 'harness-code': 'HCODE', 'harness-dep': 'HDEP', 'harness-test': 'HTEST' },
        baseBranch: 'origin/main',
      });
    });

    it('links each ADR with paths: into .claude/rules/ as a REAL relative symlink', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const link = join(cwd, '.claude/rules/hadr-001-adr-content.md');
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(readlinkSync(link)).toBe('../../.archgate/adrs/HADR-001-adr-content.md');
      expect(readFileSync(link, 'utf8')).toBe(read('.archgate/adrs/HADR-001-adr-content.md'));
      const linked = readdirSync(join(cwd, '.claude/rules')).filter((f) => f.endsWith('.md'));
      const scoped = readdirSync(join(cwd, '.archgate/adrs')).filter(
        (f) => f.endsWith('.md') && /^paths: \[/m.test(read(`.archgate/adrs/${f}`)),
      );
      expect(linked.sort()).toEqual(scoped.map((f) => f.toLowerCase()).sort());
    });

    it('oxfmt skips the tool-owned rules code, and no personal Claude settings are written', async () => {
      // ARRANGE
      // ACT
      await run(FULL);
      // ASSERT
      const actual = has('.claude/settings.local.json');
      expect(actual).toBe(false);
      expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).toContain('.archgate/**/*.ts');
      expect(has('.archgate/lint')).toBe(false);
    });
  });

  describe('run — archgate optional packs', () => {
    it('installs the HMOD pack and registers its domain when chosen', async () => {
      // ARRANGE
      // ACT
      await run({ ...FULL, archgate: { packs: ['hmod'] } });
      // ASSERT
      const actual = has('.archgate/adrs/HMOD-004-pure-classifier.rules.ts');
      expect(actual).toBe(true);
      expect(lstatSync(join(cwd, '.claude/rules/hmod-004-pure-classifier.md')).isSymbolicLink()).toBe(true);
      expect(JSON.parse(read('.archgate/config.json')).domains['harness-module']).toBe('HMOD');
    });

    it('installs the EVL pack, its rule links and its domain when chosen, without the HMOD pack', async () => {
      // ARRANGE
      const adrs = [
        'EVL-001-skill-eval-layout',
        'EVL-002-case-identity-and-scoring',
        'EVL-003-fixture-claims',
        'EVL-004-grader-contracts',
      ];
      const hmod = '.archgate/adrs/HMOD-001-source-layout.md';
      // ACT
      await run({ ...FULL, archgate: { packs: ['evl'] } });
      // ASSERT
      expect(adrs.filter((adr) => !has(`.archgate/adrs/${adr}.md`))).toEqual([]);
      const links = adrs.map((adr) => join(cwd, `.claude/rules/${adr.toLowerCase()}.md`));
      expect(links.filter((link) => !lstatSync(link).isSymbolicLink())).toEqual([]);
      expect(JSON.parse(read('.archgate/config.json')).domains['harness-eval']).toBe('EVL');
      expect(has(hmod)).toBe(false);
    });
  });

  describe('run — archgate not selected', () => {
    it('writes no .archgate/ folder', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['vitest'] });
      // ASSERT
      const actual = has('.archgate');
      expect(actual).toBe(false);
    });
  });
});

describe('failure cases', () => {
  describe('run — archgate optional packs', () => {
    it('refuses an unknown pack before writing anything', async () => {
      // ARRANGE
      const unknownPack: Answers = { ...FULL, archgate: { packs: ['nope'] } };
      // ACT
      const attempt = run(unknownPack);
      // ASSERT
      await expect(attempt).rejects.toThrow(/nope/);
      expect(has('.archgate')).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('run — husky with neither oxlint nor oxfmt', () => {
    it('ships no lint-staged and no .lintstagedrc.json beside verify, since lint-staged would have nothing to run', async () => {
      // ARRANGE
      const answers = { integrations: ['husky', 'verify'], husky: { hooks: ['pre-commit'] } } satisfies Answers;
      // ACT
      await run(answers, {});
      // ASSERT
      expect(has('.lintstagedrc.json')).toBe(false);
      expect(npmInstall()?.args).not.toContain('lint-staged');
      expect(read('.husky/pre-commit')).toContain('hancrafted verify commit --from-hook');
    });

    it('writes no lint-staged block into pre-commit without verify', async () => {
      // ARRANGE
      const answers = { integrations: ['husky'], husky: { hooks: ['pre-commit'] } } satisfies Answers;
      // ACT
      await run(answers, {});
      // ASSERT
      expect(has('.husky/pre-commit')).toBe(false);
      expect(has('.lintstagedrc.json')).toBe(false);
      expect(npmInstall()?.args).not.toContain('lint-staged');
    });

    it('leaves lint-staged out of the dependencies knip expects', async () => {
      // ARRANGE
      const answers = { integrations: ['knip', 'husky', 'verify'], husky: { hooks: ['pre-commit'] } } satisfies Answers;
      // ACT
      await run(answers, {});
      // ASSERT
      expect(JSON.parse(read('knip.json')).ignoreDependencies).not.toContain('lint-staged');
    });
  });

  describe('run — package.json surgical merge', () => {
    it('sets the tool scripts and preserves everything else', async () => {
      // ARRANGE
      writeFileSync(
        join(cwd, 'package.json'),
        JSON.stringify({
          name: 'my-project',
          version: '1.2.3',
          dependencies: { left: '^1.0.0' },
          scripts: { start: 'node server.js' },
        }),
      );
      // ACT
      await run(FULL, {});
      // ASSERT
      const pkg = readPkg();
      expect(pkg.name).toBe('my-project');
      expect(pkg.version).toBe('1.2.3');
      expect(pkg.dependencies).toEqual({ left: '^1.0.0' });
      expect(pkg.scripts.start).toBe('node server.js');
      expect(pkg.scripts.verify).toBeDefined();
      expect(pkg.scripts['verify:commit']).toBeDefined();
      expect(pkg.scripts.prepare).toBe('husky');
      expect(pkg.scripts.format).toBe('oxfmt .');
      expect(pkg.scripts.test).toBe('vitest run');
    });

    it('auto-inits a minimal package.json when none exists', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const pkg = readPkg();
      expect(pkg.name).toBe(basename(cwd));
      expect(pkg.scripts.verify).toBeDefined();
    });
  });

  describe('run — cross-Integration composition', () => {
    it('excludes the tool-owned archgate code from oxfmt when archgate is selected', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const actual = JSON.parse(read('.oxfmtrc.json')).ignorePatterns;
      expect(actual).toContain('.archgate/**/*.ts');
    });

    it('leaves every ADR markdown file alone, so a long inline files: list survives a commit', async () => {
      // ARRANGE
      await run(FULL, {});
      const long = Array.from({ length: 12 }, (_, index) => `'packages/package-number-${index}/package.json'`);
      const adr = `---\ntype: adr\nid: ARCH-001\nfiles: [${long.join(', ')}]\n---\n\n# Long\n`;
      mkdirSync(join(cwd, '.archgate/adrs'), { recursive: true });
      writeFileSync(join(cwd, '.archgate/adrs/ARCH-001-long.md'), adr);
      const oxfmt = join(sourceTreeRoot(), 'node_modules', '.bin', 'oxfmt');
      // ACT
      const formatted = spawnSync(
        oxfmt,
        ['--write', '--no-error-on-unmatched-pattern', '.archgate/adrs/ARCH-001-long.md'],
        { cwd, encoding: 'utf8' },
      );
      // ASSERT
      expect({ status: formatted.status, error: formatted.error }).toEqual({ status: 0, error: undefined });
      expect(read('.archgate/adrs/ARCH-001-long.md')).toBe(adr);
    });

    it('keeps the tool-owned archgate code in oxfmt when archgate is not selected', async () => {
      // ARRANGE
      const answers: Answers = { integrations: ['oxfmt'] };
      // ACT
      await run(answers, {});
      // ASSERT
      const actual = JSON.parse(read('.oxfmtrc.json')).ignorePatterns;
      expect(actual).not.toContain('.archgate/**/*.ts');
      expect(actual).not.toContain('.archgate/adrs/*.md');
    });
  });

  describe('run — oxlint rule injection', () => {
    it('offers all five clean-code rules by default and installs the type-aware backend', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['oxlint'] }, {});
      // ASSERT
      const { rules } = JSON.parse(read('.oxlintrc.json'));
      for (const rule of ['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines']) {
        expect(rules[rule]).toBeDefined();
      }
      expect(npmInstall()?.args).toEqual(expect.arrayContaining(['oxlint', 'oxlint-tsgolint']));
      expect(readPkg().scripts.lint).toBe('oxlint --type-aware .');
    });
  });

  describe('run — removed integrations', () => {
    it('leaves no ESLint or Prettier file, dependency or script behind', async () => {
      // ARRANGE
      const removed = ['eslint.config.mjs', '.prettierrc.json', '.prettierignore'];
      // ACT
      await run(FULL);
      // ASSERT
      for (const file of removed) expect(has(file)).toBe(false);
      const everything = JSON.stringify([npmInstall()?.args, readPkg().scripts]);
      expect(everything).not.toMatch(/eslint|prettier/);
    });
  });

  describe('run — external commands', () => {
    it('installs pinned archgate and never shells out to `archgate init` (v4 direct-write)', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const install = npmInstall();
      expect(install?.args).toEqual(expect.arrayContaining(['install', '--save-dev']));
      for (const dep of ['typescript@7', 'oxlint', 'oxfmt', `vitest@${VITEST_RANGE}`, 'husky', 'lint-staged']) {
        expect(install?.args).toContain(dep);
      }
      expect(install?.args.some((a) => a.startsWith('archgate@'))).toBe(true);
      expect(install?.args).not.toContain('archgate');

      const cmdLine = (c: ProcessRequest) => `${c.command} ${c.args.join(' ')}`;
      expect(calls.some((c) => cmdLine(c) === 'npx archgate init')).toBe(false);
      const huskyIdx = calls.findIndex((c) => cmdLine(c) === 'npx husky');
      expect(huskyIdx).toBeGreaterThanOrEqual(0);
      expect(calls.findIndex((c) => c.args[0] === 'install')).toBeLessThan(huskyIdx);
    });
  });

  describe('run — idempotency', () => {
    it('a second run overwrites tool-owned files but leaves package.json unchanged', async () => {
      // ARRANGE
      await run(FULL, {});
      const firstPkg = read('package.json');
      const firstOxlint = read('.oxlintrc.json');

      // ACT
      await run(FULL, {});
      // ASSERT
      expect(read('package.json')).toBe(firstPkg);
      expect(read('.oxlintrc.json')).toBe(firstOxlint);
    });

    it('preserves user-modified archgate seed files across re-runs (headless, seed-once)', async () => {
      // ARRANGE
      await run(FULL);
      const cfg = JSON.stringify({ domains: { security: 'SEC' }, baseBranch: 'origin/develop', custom: 1 }, null, 2);
      writeFileSync(join(cwd, '.archgate/config.json'), cfg);
      writeFileSync(join(cwd, '.archgate/adrs/HADR-001-adr-content.md'), 'CLOBBERED');
      // ACT
      await run(FULL);
      // ASSERT
      const merged = JSON.parse(read('.archgate/config.json'));
      expect(merged.domains.security).toBe('SEC');
      expect(merged.domains['harness-adr']).toBe('HADR');
      expect(merged.custom).toBe(1);
      expect(read('.archgate/adrs/HADR-001-adr-content.md')).not.toBe('CLOBBERED');
    });
  });
});
