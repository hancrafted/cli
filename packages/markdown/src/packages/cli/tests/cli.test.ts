import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CONFIG = 'fixtures/conformance/frontmatter/hancrafted.config.yaml';

const CORPUS_ROOT = 'fixtures/conformance/frontmatter';

const USAGE_LEAD = 'usage: hancrafted markdown';

const REJECTED = 'CONFIG_REJECTED';

const GOVERNED = 'governed';

const INVISIBLE = 'invisible';

const entry = resolve('../cli/src/main.ts');

let planted = '';

let plantedConfig = '';

let configless = '';

function mh(...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8' });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

function mhIn(cwd: string, ...args: readonly string[]): { stdout: string; stderr: string; code: number | null } {
  const run = spawnSync(process.execPath, [entry, 'markdown', ...args], { encoding: 'utf8', cwd });
  return { stdout: run.stdout, stderr: run.stderr, code: run.status };
}

const LOCAL_CONFIG = 'hancrafted.config.yaml';

const STALE_CASE = 'docs/freshness/stale.md';

const PINNED = '2026-12-01T00:00:00Z';

const BOTH_MODULES = ['frontmatter', 'body-structure'];

const INTEGRATED_ROOT = 'fixtures/conformance/integrated/docs/headings__nested-spine-beside-frontmatter';

const INTEGRATED_CONFIG = `${INTEGRATED_ROOT}/hancrafted.config.yaml`;

beforeAll(() => {
  planted = mkdtempSync(join(tmpdir(), 'mh-cli-audit-'));

  mkdirSync(join(planted, 'node_modules', 'pkg'), { recursive: true });
  mkdirSync(join(planted, '.git'), { recursive: true });

  writeFileSync(join(planted, 'kept.md'), '');
  writeFileSync(join(planted, 'node_modules', 'pkg', 'refused.md'), '');
  writeFileSync(join(planted, '.git', 'refused.md'), '');

  configless = mkdtempSync(join(tmpdir(), 'mh-no-config-'));

  plantedConfig = join(planted, 'walker.config.yaml');
  writeFileSync(
    plantedConfig,
    [
      'markdown:',
      '  frontmatter:',
      '    rules:',
      '      - ruleId: every-markdown-file',
      "        folders: ['./', 'node_modules/', 'node_modules/pkg/', '.git/']",
      '        intent: Governs every markdown file the walker enumerates',
      '        fields:',
      '          type:',
      '            presence: required',
      '',
    ].join('\n'),
  );
});

afterAll(() => {
  rmSync(planted, { recursive: true, force: true });
  rmSync(configless, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('mh', () => {
    it('answers a governed query on stdout and exits 0', () => {
      // ARRANGE
      const success = 0;
      const empty = '';
      // ACT
      const run = mh('query', 'docs/reference/api-limits.md', '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(success);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.governance).toBe(GOVERNED);
    });

    it('answers an audit on stdout and exits 0', () => {
      // ARRANGE
      const success = 0;
      const empty = '';
      const auditing = 'audit';
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(success);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).command).toBe(auditing);
    });

    it('nests every rule row under the Module that declared it', () => {
      // ARRANGE
      const declaredRules = 10;
      const moduleName = 'frontmatter';
      const rowShape = ['rule', 'won', 'shadowed', 'shadowedBy', 'excluded'];
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', CONFIG);
      const modules = JSON.parse(run.stdout).result.modules;
      const rows = modules[0].rules;
      // ASSERT
      expect(modules[0].module).toBe(moduleName);
      expect(rows).toHaveLength(declaredRules);
      expect(Object.keys(rows[0])).toEqual(rowShape);
    });

    it('nests what the config asks of a path under the Module asking it', () => {
      // ARRANGE
      const expected = [{ module: 'frontmatter', ruleId: 'reference' }];
      // ACT
      const run = mh('query', 'docs/reference/api-limits.md', '--config', CONFIG);
      const result = JSON.parse(run.stdout).result as { modules: { module: string; rule: { ruleId: string } }[] };
      const actual = result.modules.map((block) => ({ module: block.module, ruleId: block.rule.ruleId }));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers an ungoverned path as invisible and still exits 0', () => {
      // ARRANGE
      const success = 0;
      // ACT
      const run = mh('query', 'README.md', '--config', CONFIG);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(run.code).toBe(success);
      expect(body.result.governance).toBe(INVISIBLE);
      expect(body.result.modules).toBe(undefined);
    });
  });

  describe('mh --help', () => {
    it('answers on stdout and exits 0', () => {
      // ARRANGE
      const nothingWrong = 0;
      const empty = '';
      // ACT
      const run = mh('--help');
      // ASSERT
      expect(run.code).toBe(nothingWrong);
      expect(run.stderr).toBe(empty);
      expect(run.stdout.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('names all four reporting commands and the exit codes a caller must read', () => {
      // ARRANGE
      const commands = ['check', 'query', 'audit', 'assess'];
      const contract = 'CONFIG_REJECTED';
      const reference = 'https://github.com/hancrafted/markdown-harness';
      // ACT
      const help = mh('--help').stdout;
      // ASSERT
      for (const command of commands) expect(help).toContain(command);
      expect(help).toContain(contract);
      expect(help).toContain(reference);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('names every Module that implements the command when no Module is named', () => {
      // ARRANGE
      const expected = { code: 1, modules: BOTH_MODULES };
      // ACT
      const run = mh('check', '--root', INTEGRATED_ROOT, '--config', INTEGRATED_CONFIG);
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('runs only the named Module, and its exit code reflects only that Module', () => {
      // ARRANGE
      const expected = {
        full: { code: 1, modules: BOTH_MODULES },
        scoped: { code: 0, modules: ['body-structure'], invalidFiles: 0 },
      };
      // ACT
      const full = mh('check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const scoped = mh('body-structure', 'check', '--root', CORPUS_ROOT, '--config', CONFIG);
      const scopedBody = JSON.parse(scoped.stdout);
      const actual = {
        full: { code: full.code, modules: JSON.parse(full.stdout).modules },
        scoped: {
          code: scoped.code,
          modules: scopedBody.modules,
          invalidFiles: scopedBody.result.summary.invalidFiles,
        },
      };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers a scoped query with only the claims of the named Module', () => {
      // ARRANGE
      const expected = { modules: ['frontmatter'], blocks: ['frontmatter'] };
      // ACT
      const run = mh('frontmatter', 'query', 'docs/titles/new.md', '--config', INTEGRATED_CONFIG);
      const body = JSON.parse(run.stdout) as { modules: string[]; result: { modules?: { module: string }[] } };
      const actual = { modules: body.modules, blocks: (body.result.modules ?? []).map((block) => block.module) };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names only the Modules that implement assess on an unscoped assessment', () => {
      // ARRANGE
      const expected = { code: 0, modules: ['frontmatter'] };
      // ACT
      const run = mhIn(CORPUS_ROOT, 'assess', STALE_CASE, '--config', LOCAL_CONFIG, '--now', PINNED);
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('mh', () => {
    it('puts usage on stderr, nothing on stdout, and exits 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('--verbose');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('puts a config that does not exist on stdout, nothing on stderr, and exits 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('query', 'docs/a.md', '--config', 'no-such-config.yaml');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.error).toBe(REJECTED);
    });

    it('defaults the bare invocation to check and rejects the missing default config', () => {
      // ARRANGE
      const refused = 2;
      const checking = 'check';
      const notFound = 'CONFIG_NOT_FOUND';
      const empty = '';
      // ACT
      const run = mhIn(configless);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(body.command).toBe(checking);
      expect(body.result.faults.map((fault: { code: string }) => fault.code)).toEqual([notFound]);
    });

    it('refuses a root that does not exist rather than auditing an empty corpus', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('audit', '--root', 'no-such-directory', '--config', CONFIG);
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });

    it('rejects a config on stdout even though the command was audit', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('audit', '--root', CORPUS_ROOT, '--config', 'no-such-config.yaml');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stderr).toBe(empty);
      expect(JSON.parse(run.stdout).result.error).toBe(REJECTED);
    });

    it('refuses a root combined with a query', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('--root', 'docs', 'query', 'docs/a.md');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
    });
  });

  describe('mh --help', () => {
    it('refuses help beside a real command, on stderr and exit 2', () => {
      // ARRANGE
      const refused = 2;
      const empty = '';
      // ACT
      const run = mh('check', '--help');
      // ASSERT
      expect(run.code).toBe(refused);
      expect(run.stdout).toBe(empty);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('refuses a scoped command the Module does not implement, naming the Modules that do', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason = 'body-structure does not implement assess; frontmatter does';
      // ACT
      const run = mhIn(CORPUS_ROOT, 'body-structure', 'assess', STALE_CASE, '--config', LOCAL_CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
      expect(run.stderr).toContain(USAGE_LEAD);
    });

    it('refuses an unknown Module name, naming the known Modules', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason =
        '"frontmater" is neither a command nor a Module. Commands: check, query, audit, assess, index. Modules: frontmatter, body-structure';
      // ACT
      const run = mh('frontmater', 'check', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
    });

    it('refuses a Module name with no command, naming the commands it implements', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      const reason = 'body-structure needs a command: check, query, audit';
      // ACT
      const run = mh('body-structure', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr).toContain(reason);
    });

    it('refuses the retired flag form of a command rather than aliasing it', () => {
      // ARRANGE
      const expected = { code: 2, stdout: '' };
      // ACT
      const run = mh('--check', '--root', CORPUS_ROOT, '--config', CONFIG);
      // ASSERT
      expect({ code: run.code, stdout: run.stdout }).toEqual(expected);
      expect(run.stderr.slice(0, USAGE_LEAD.length)).toBe(USAGE_LEAD);
    });
  });
});

describe('edge cases', () => {
  describe('mh', () => {
    it('writes JSON with two-space indentation and a trailing newline', () => {
      // ARRANGE
      const indented = '\n  "command"';
      const trailing = '}\n';
      // ACT
      const run = mh('query', 'README.md', '--config', CONFIG);
      // ASSERT
      expect(run.stdout).toContain(indented);
      expect(run.stdout.slice(-trailing.length)).toBe(trailing);
    });

    it('echoes path and config exactly as written, and normalises only inside the result', () => {
      // ARRANGE
      const written = './docs/reference/api-limits.md';
      const normalised = 'docs/reference/api-limits.md';
      // ACT
      const run = mh('query', written, '--config', CONFIG);
      const body = JSON.parse(run.stdout);
      // ASSERT
      expect(body.path).toBe(written);
      expect(body.config).toBe(CONFIG);
      expect(body.result.path).toBe(normalised);
    });

    it('never lets a refused directory into the corpus it audits', () => {
      // ARRANGE
      const onlyKeptMd = 1;
      // ACT
      const run = mh('audit', '--root', planted, '--config', plantedConfig);
      const rows = JSON.parse(run.stdout).result.modules[0].rules;
      // ASSERT
      expect(rows[0].won).toBe(onlyKeptMd);
    });

    it('echoes an audit root and config exactly as written, never resolved', () => {
      // ARRANGE
      const written = './fixtures/conformance/frontmatter';
      // ACT
      const run = mh('audit', '--root', written, '--config', CONFIG);
      // ASSERT
      expect(JSON.parse(run.stdout).root).toBe(written);
      expect(JSON.parse(run.stdout).config).toBe(CONFIG);
    });

    it('emits nothing at all on stdout when argv is refused', () => {
      // ARRANGE
      const empty = '';
      // ACT
      const run = mh('check', 'audit', '--config', CONFIG);
      // ASSERT
      expect(run.stdout).toBe(empty);
    });
  });

  describe('mh --help', () => {
    it('answers where the default command cannot, having opened no config', () => {
      // ARRANGE
      const nothingWrong = 0;
      const cannotReport = 2;
      // ACT
      const help = mhIn(configless, '--help');
      const bare = mhIn(configless);
      // ASSERT
      expect(bare.code).toBe(cannotReport);
      expect(help.code).toBe(nothingWrong);
    });

    it('opens with the very text a refusal puts on stderr, so the two cannot drift', () => {
      // ARRANGE
      const refusedArgv = '--verbose';
      // ACT
      const refusal = mh(refusedArgv).stderr;
      const help = mh('--help').stdout;
      // ASSERT
      expect(refusal.length).toBeGreaterThan(0);
      expect(help.slice(0, refusal.length)).toBe(refusal);
    });

    it('never offers a Module name without a command, which the parser refuses', () => {
      // ARRANGE
      const optionalAfterModule = /\[<module>\]\s+\[check\]/;
      const defaultCommand = 'check';
      // ACT
      const help = mh('--help').stdout;
      const synopsis = help.slice(0, help.indexOf('\n\n'));
      // ASSERT
      expect(synopsis).toContain(defaultCommand);
      expect(synopsis).not.toMatch(optionalAfterModule);
    });

    it('names all four refusals about a Module that add a line after the synopsis', () => {
      // ARRANGE
      const refusals = [
        'an unknown name',
        'a name with no command',
        'a command the named Module does not implement',
        'a command no Module implements',
      ];
      // ACT
      const help = mh('--help').stdout.replaceAll(/\s+/g, ' ');
      // ASSERT
      for (const refusal of refusals) expect(help).toContain(refusal);
    });
  });

  describe('mh <module-key> <command>', () => {
    it('names the scoped Module on a response refusing the config', () => {
      // ARRANGE
      const expected = { code: 2, modules: ['frontmatter'], error: REJECTED };
      // ACT
      const run = mh('frontmatter', 'audit', '--root', CORPUS_ROOT, '--config', 'no-such-config.yaml');
      const body = JSON.parse(run.stdout);
      const actual = { code: run.code, modules: body.modules, error: body.result.error };
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes the flags before the command as well as after it', () => {
      // ARRANGE
      const expected = { code: 1, modules: ['frontmatter'] };
      // ACT
      const run = mh('--root', CORPUS_ROOT, 'frontmatter', '--config', CONFIG, 'check');
      const actual = { code: run.code, modules: JSON.parse(run.stdout).modules };
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
