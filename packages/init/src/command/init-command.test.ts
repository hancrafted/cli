import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest, ProcessResult, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { CONFIG, configFrom, writtenIn } from '../config/project-setup.testing.ts';
import { createInitCommand } from '../index.ts';

const CWD = '/project' as AbsolutePath;

const tree = treeAssets(sourceTreeRoot());

const ASSETS: Readonly<Record<string, string>> = Object.fromEntries(
  ['packages/adr/packs/', 'packages/init/assets/']
    .flatMap((prefix) => tree.list(prefix))
    .map((id) => [id, tree.text(id)]),
);

interface Answer {
  code: Outcome;
  out: string;
  err: string;
  ports: ReturnType<typeof memoryPorts>;
}

async function run(argv: string[], seed: MemorySeed = {}): Promise<Answer> {
  const ports = memoryPorts({ assets: ASSETS, directories: [CWD], ...seed });
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createInitCommand(ports, { version: '9.9.9', config: configFrom(text(ports, CONFIG)) }).run(
    argv,
    io,
    placeAt(CWD),
  );
  return { code, out, err, ports };
}

const text = (ports: ReturnType<typeof memoryPorts>, relative: string): string | undefined => {
  const read = ports.fs.read(`${CWD}/${relative}` as AbsolutePath);
  return read.kind === 'text' ? read.text : undefined;
};

describe('success cases', () => {
  describe('init --yes', () => {
    it('applies the full harness: files, hooks, scripts, a git init and the installs', async () => {
      // ARRANGE
      // ACT
      const { code, ports } = await run(['--yes']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(text(ports, '.oxlintrc.json')).toContain('typescript/no-floating-promises');
      expect(text(ports, '.husky/pre-commit')).toContain('hancrafted verify commit --from-hook');
      expect(text(ports, 'package.json')).toContain('"verify": "hancrafted verify all"');
      expect(ports.modeOf(`${CWD}/.husky/pre-commit`)).toBe(0o755);
      const commands = ports.ran().map((request) => `${request.command} ${request.args[0]}`);
      expect(commands).toEqual(expect.arrayContaining(['git init', 'npm install', 'npx husky']));
      const gitInit = ports.ran().find((request) => request.command === 'git' && request.args[0] === 'init');
      expect(gitInit?.args).toEqual(['init', '--quiet', '-b', 'main']);
    });

    it('pins the binary version and leaves the slot pool on in the seeded hancrafted.config.yaml', async () => {
      // ARRANGE
      // ACT
      const { ports } = await run(['--yes']);
      // ASSERT
      const config = writtenIn(text(ports, CONFIG) ?? '');
      expect(config).toMatchObject({ hancraftedVersion: '9.9.9', project: { baseBranch: 'main' } });
      expect(config.slots).toBeUndefined();
    });

    it('seeds adrPacks, the field adr sync reads the pack choice from, even when no optional pack is chosen', async () => {
      // ARRANGE
      // ACT
      const { ports } = await run(['--yes']);
      // ASSERT
      const config = writtenIn(text(ports, CONFIG) ?? '');
      expect(config.adr?.packs).toEqual([]);
    });

    it('seeds project.documentFiles with the markdown and skill folders of the generated project, and not the ADR folder', async () => {
      // ARRANGE
      // ACT
      const { ports } = await run(['--yes']);
      // ASSERT
      const config = writtenIn(text(ports, CONFIG) ?? '');
      expect(config.project?.documentFiles).toEqual([
        '*.md',
        'docs/**/*.md',
        '.agents/skills/**/*.md',
        'skills/**/*.md',
      ]);
    });

    it.each([
      ['skills', '.agents/skills/**/*.md'],
      ['evals', 'skills/**/*.md'],
    ])('seeds project.documentFiles with the skill folder the %s integration creates', async (id, glob) => {
      // ARRANGE
      const argv = ['--yes', `--integrations=${id}`];
      // ACT
      const { ports } = await run(argv);
      // ASSERT
      const config = writtenIn(text(ports, CONFIG) ?? '');
      expect(config.project?.documentFiles).toEqual(['*.md', 'docs/**/*.md', glob]);
    });

    it('names the planned changes and the follow-up before it reports done', async () => {
      // ARRANGE
      // ACT
      const { out } = await run(['--yes']);
      // ASSERT
      expect(out).toContain('Planned changes:');
      expect(out).toContain('Run `npx archgate plugin install`');
      expect(out).toContain('run `hancrafted` from your PATH');
      expect(out).toContain('command -v hancrafted');
      expect(out.trimEnd().endsWith('Done. Review the changes and commit when ready.')).toBe(true);
    });
  });

  describe('init --help', () => {
    it.each([[['--help']], [['render', '-h']]])(
      'prints the usage on stdout, exits 0 and runs nothing for %j',
      async (argv) => {
        // ARRANGE
        // ACT
        const { code, out, err, ports } = await run(argv);
        // ASSERT
        expect(code).toBe('succeeded');
        expect(out).toContain('usage: hancrafted init');
        expect(err).toBe('');
        expect(ports.ran()).toEqual([]);
      },
    );

    it('says what --yes installs, how ADR packs are chosen and kept, and where to list them', async () => {
      // ARRANGE
      const needles = [
        'init --yes installs',
        'archgate — deterministic ADR governance',
        'core ADR pack only',
        'adr.packs',
        'hancrafted.config.yaml',
        'hancrafted adr sync --pack',
        'hancrafted adr packs list',
      ];
      // ACT
      const { out } = await run(['--help']);
      // ASSERT
      expect(needles.filter((needle) => !out.includes(needle))).toEqual([]);
    });
  });

  describe('init --yes output', () => {
    const insideARepository = (request: ProcessRequest): ProcessResult | undefined =>
      request.args[0] === 'rev-parse' ? { code: 0, stdout: 'true\n', stderr: '', milliseconds: 0 } : undefined;

    it('prints each planned change and each notice once, and the apply log adds only commands', async () => {
      // ARRANGE
      const manifest = JSON.stringify({ name: 'app', devDependencies: { 'ts-jest': '^29.0.0' } });
      const seed: MemorySeed = {
        files: { [`${CWD}/package.json`]: manifest },
        respond: (request) => insideARepository(request) ?? { code: 0, stdout: '', stderr: '', milliseconds: 0 },
      };
      // ACT
      const { out } = await run(['--yes'], seed);
      // ASSERT
      const lines = out.split('\n');
      expect(lines.filter((line) => line === 'write  .oxlintrc.json')).toHaveLength(1);
      expect(lines.filter((line) => line.startsWith('warning: TypeScript 6'))).toHaveLength(1);
      const applyLog = lines.filter((line) => line.startsWith('  '));
      expect(applyLog.filter((line) => !/^ {2}(init|install|run|eol|skip|label) /.test(line))).toEqual([]);
    });
  });

  describe('init --dry-run', () => {
    it('prints the plan and changes nothing', async () => {
      // ARRANGE
      // ACT
      const { code, out, ports } = await run(['--yes', '--dry-run']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out).toContain('Planned changes (dry run):');
      expect(out).toContain('Dry run — nothing was changed.');
      expect(text(ports, 'package.json')).toBeUndefined();
      expect(ports.ran().filter((request) => request.args[0] !== 'rev-parse' && request.command !== 'git')).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('init', () => {
    it('answers usage and exit 2 for an argument it does not know', async () => {
      // ARRANGE
      // ACT
      const { code, err } = await run(['--nope']);
      // ASSERT
      expect(code).toBe('invalidCall');
      expect(err).toContain('usage: hancrafted init');
    });

    it.each([[[]], [['--dry-run']]])(
      'exits 2 at once with "pass --yes" when %j has no --yes and no terminal to ask in',
      async (argv) => {
        // ARRANGE
        const seed: MemorySeed = { interactive: false };
        // ACT
        const { code, err, ports } = await run(argv, seed);
        // ASSERT
        expect(code).toBe('invalidCall');
        expect(err).toContain('pass --yes');
        expect(ports.ran()).toEqual([]);
      },
    );

    it('stops on an unsupported package manager before it writes anything', async () => {
      // ARRANGE
      const seed: MemorySeed = { files: { [`${CWD}/pnpm-lock.yaml`]: '' } };
      // ACT
      const { code, err, ports } = await run(['--yes'], seed);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toMatch(/pnpm.*not supported/s);
      expect(text(ports, '.npmrc')).toBeUndefined();
      expect(ports.ran().every((request) => request.command === 'git')).toBe(true);
    });

    it('stops on a project a hancrafted run already set up and points to hancrafted update', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { [`${CWD}/.hancrafted/manifest.json`]: '{}\n', [`${CWD}/${CONFIG}`]: '{}\n' },
      };
      // ACT
      const { code, err, ports } = await run(['--yes'], seed);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('hancrafted update');
      expect(text(ports, 'package.json')).toBeUndefined();
    });

    it('reports a failing command as an environment problem and exits 3', async () => {
      // ARRANGE
      const respond: MemorySeed['respond'] = (request) => ({
        code: request.command === 'npm' ? 1 : 0,
        stdout: '',
        stderr: '',
        milliseconds: 0,
      });
      // ACT
      const { code, err } = await run(['--yes'], { respond });
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(err).toContain('npm install --save-dev');
    });
  });
});

describe('edge cases', () => {
  describe('init render', () => {
    it('renders into the folder and reports on the command line', async () => {
      // ARRANGE
      // ACT
      const { code, out, ports } = await run(['render', '/render']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out).toContain('Rendered the greenfield harness 9.9.9 into /render/target');
      expect(ports.fs.read('/render/report.json' as AbsolutePath).kind).toBe('text');
      expect(ports.ran().filter((request) => request.command !== 'git')).toEqual([]);
    });
  });

  describe('init', () => {
    it('refuses an optional ADR pack the packs do not list', async () => {
      // ARRANGE
      // ACT
      const { code, err } = await run(['render', '/render', '--packs', 'nope']);
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(err).toContain('unknown optional ADR pack "nope"');
    });
  });
});
