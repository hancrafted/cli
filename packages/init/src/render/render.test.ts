import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setupAt } from '../config/project-setup.testing.ts';
import { renderCommand } from './render.impure.ts';
import type { RenderReport } from './report.types.ts';

const VERSION = '0.2.0';

let project: AbsolutePath;
let out: string;
let printed: string[];
let errors: string[];

const io = (): Io => ({
  out: (text) => void printed.push(text),
  err: (text) => void errors.push(text),
  readStdin: async () => '',
});

const render = (args: string[]) =>
  renderCommand(args, {
    ports: nodePorts(treeAssets(sourceTreeRoot())),
    cwd: project,
    io: io(),
    ...setupAt(nodePorts(), project, VERSION),
  });

const touch = (relative: string, contents: string): void => {
  mkdirSync(path.join(project, relative, '..'), { recursive: true });
  writeFileSync(path.join(project, relative), contents);
};

const git = (...args: string[]): void => {
  execFileSync('git', args, { cwd: project, stdio: 'ignore' });
};

const report = (): RenderReport => JSON.parse(readFileSync(path.join(out, 'report.json'), 'utf8')) as RenderReport;
const rendered = (relative: string): string => readFileSync(path.join(out, 'target', relative), 'utf8');
const entry = (relative: string) => report().files.find((file) => file.path === relative);

function brownfield(): void {
  touch('package.json', JSON.stringify({ name: 'old', devDependencies: { eslint: '^9.0.0', prettier: '^3.0.0' } }));
  touch('eslint.config.mjs', 'export default [];\n');
  touch('.prettierrc.json', '{}\n');
  touch('.archgate/adrs/GEN-001-adr.md', '# old\n');
  touch('.archgate/adrs/GEN-001-adr.rules.ts', '');
  touch('.archgate/adrs/GEN-003-our-own.md', '# ours\n');
  touch('.husky/pre-commit', 'npm run verify:commit\n');
}

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), 'harness-render-project-')) as AbsolutePath;
  out = path.join(mkdtempSync(path.join(tmpdir(), 'harness-render-out-')), 'render');
  printed = [];
  errors = [];
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
  rmSync(path.dirname(out), { recursive: true, force: true });
});

describe('success cases', () => {
  it('renders the greenfield harness of its own version into <out>/target, even for a brownfield project', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await render([out]);
    // ASSERT
    expect(code).toBe('succeeded');
    expect(report().harnessVersion).toBe(VERSION);
    expect(existsSync(path.join(out, 'target', '.oxlintrc.json'))).toBe(true);
    expect(rendered('AGENTS.md')).toContain('harness:begin');
    expect(existsSync(path.join(out, 'target', 'eslint.config.mjs'))).toBe(false);
  });

  it('names how the harness owns each rendered file', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await render([out]);
    // ASSERT
    const owners = Object.fromEntries(report().files.map((file) => [file.path, file.owner]));
    expect(owners).toMatchObject({
      'hancrafted.config.yaml': { kind: 'file', policy: 'seed' },
      '.oxlintrc.json': { kind: 'file', policy: 'tool' },
      '.claude/settings.json': { kind: 'json', policy: 'tool' },
      'AGENTS.md': { kind: 'block', policy: 'tool' },
      '.husky/pre-commit': { kind: 'block', policy: 'tool' },
      '.gitignore': { kind: 'line', policy: 'union' },
      '.archgate/adrs/HADR-001-adr-content.md': { kind: 'file', policy: 'tool' },
      '.archgate/rules.d.ts': { kind: 'file', policy: 'seed' },
      '.claude/rules/hadr-002-adr-layout-and-frontmatter.md': { kind: 'link', policy: 'tool' },
    });
    expect(entry('AGENTS.md')).toMatchObject({ marker: 'html' });
    expect(entry('.npmrc')).toMatchObject({ owner: { kind: 'block', policy: 'tool' }, marker: 'hash' });
    expect(entry('package.json')?.patch).toEqual({ type: 'module', engines: { node: '>=24 <25 || >=26' } });
  });

  it('reports a file a command writes as a seed with that command, and keeps it out of the rendered tree', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await render([out]);
    // ASSERT
    expect(entry('docs/drive/binding.yml')).toMatchObject({
      owner: { kind: 'file', policy: 'seed' },
      command: expect.stringContaining('drive'),
    });
    expect(existsSync(path.join(out, 'target', 'docs', 'drive', 'binding.yml'))).toBe(false);
  });

  it('renders the harness for a folder of its own, never the subfolder pattern of the folder it is run from', async () => {
    // ARRANGE
    git('init', '--quiet');
    touch('app/package.json', '{"name":"app"}\n');
    const inFolder = { ports: nodePorts(treeAssets(sourceTreeRoot())), cwd: path.join(project, 'app') as AbsolutePath };
    // ACT
    await renderCommand([out], { ...inFolder, io: io(), ...setupAt(nodePorts(), project, VERSION) });
    // ASSERT
    expect(report().scripts.prepare).toBe('husky');
    expect(report().commands).toContain('npx husky');
    expect(report().facts.gitFolder).toBe('');
  });

  it('lists what the project must install and run, and the package.json scripts the harness sets', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await render([out]);
    // ASSERT
    const { devDependencies, commands, scripts } = report();
    expect(devDependencies).toEqual(expect.arrayContaining(['oxlint', 'oxfmt', 'fallow@3.51.0']));
    expect(commands).toContain('npx husky');
    expect(scripts.verify).toBe('hancrafted verify all');
  });

  it('reads the facts of the project: default branch, zone globs and the brownfield findings', async () => {
    // ARRANGE
    brownfield();
    git('init', '--quiet');
    git('remote', 'add', 'origin', 'git@github.com:acme/app.git');
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
    const zones = { core: { files: ['src/core/**'], mayImport: [], mayUseNode: false } };
    touch('hancrafted.config.yaml', JSON.stringify({ project: { zones } }));
    // ACT
    await render([out]);
    // ASSERT
    expect(rendered('.github/workflows/ci.yml')).toContain('trunk');
    expect(rendered('.fallowrc.json')).toContain('src/core/**');
    expect(report().existing.map((finding) => finding.where)).toContain('eslint.config.mjs');
  });

  it('lists the retired harness ADRs of the project and keeps user ADRs off the list', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await render([out]);
    // ASSERT
    expect(report().retiredAdrs).toEqual(['GEN-001-adr.md', 'GEN-001-adr.rules.ts']);
  });

  it('renders an optional ADR pack when --packs names it', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await render([out, '--packs', 'hmod']);
    // ASSERT
    expect(report().packs).toEqual(['hmod']);
    expect(readdirSync(path.join(out, 'target', '.archgate', 'adrs')).some((f) => f.startsWith('HMOD-001'))).toBe(true);
  });
});

describe('failure cases', () => {
  it('refuses an output folder that is not empty and writes nothing', async () => {
    // ARRANGE
    brownfield();
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'keep.txt'), 'x');
    // ACT
    const code = await render([out]);
    // ASSERT
    expect(code).toBe('invalidCall');
    expect(errors.join('\n')).toContain('not empty');
    expect(readdirSync(out)).toEqual(['keep.txt']);
  });

  it('exits 2 with the message for a malformed declared baseBranch and writes no report', async () => {
    // ARRANGE
    const refused = 'invalidCall';
    const declared = 'bad..x';
    git('init', '--quiet');
    touch('hancrafted.config.yaml', JSON.stringify({ project: { baseBranch: declared } }));
    // ACT
    const code = await render([out]);
    // ASSERT
    expect(code).toBe(refused);
    expect(errors.join('\n')).toContain(
      `hancrafted.config.yaml sets project.baseBranch to ${JSON.stringify(declared)}`,
    );
    expect(existsSync(path.join(out, 'report.json'))).toBe(false);
  });

  it('prints the usage when the output folder is missing', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await render([]);
    // ASSERT
    expect(code).toBe('invalidCall');
    expect(errors.join('\n')).toContain('usage: hancrafted init render <out-dir>');
  });
});

describe('edge cases', () => {
  it('never changes the project it reads', async () => {
    // ARRANGE
    brownfield();
    const before = readdirSync(project, { recursive: true, encoding: 'utf8' }).sort((a, b) => a.localeCompare(b));
    // ACT
    await render([out]);
    // ASSERT
    expect(readdirSync(project, { recursive: true, encoding: 'utf8' }).sort((a, b) => a.localeCompare(b))).toEqual(
      before,
    );
    expect(readFileSync(path.join(project, '.husky/pre-commit'), 'utf8')).toBe('npm run verify:commit\n');
  });

  it('resolves a relative output folder against the project', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await render(['.harness-render']);
    // ASSERT
    expect(code).toBe('succeeded');
    expect(existsSync(path.join(project, '.harness-render', 'report.json'))).toBe(true);
  });
});
