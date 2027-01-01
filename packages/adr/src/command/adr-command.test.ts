import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';

const CWD = '/project' as AbsolutePath;
const ROOT = 'packages/adr/packs';

const markdown = (id: string, title: string, paths: string): string =>
  `---\ntype: adr\nid: ${id}\ntitle: '${title}'\npaths: ${paths}\n---\n\n# ${title}\n`;

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    { id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001', 'HADR-002'] },
    { id: 'hmod', label: 'Module ADRs', optional: true, adrs: ['HMOD-001'] },
  ],
  history: ['GEN-001-adr', 'HADR-001-old', 'HADR-001-content', 'HADR-002-plain', 'HMOD-001-layout'],
  supportingFiles: [],
  seededFiles: ['rules.d.ts'],
};

const PACKS: Readonly<Record<string, string>> = {
  [`${ROOT}/packs.json`]: JSON.stringify(MANIFEST),
  [`${ROOT}/rules.d.ts`]: 'declare const rules: 1;\n',
  [`${ROOT}/adrs/HADR-001-content.md`]: markdown('HADR-001', 'Content', "['.archgate/adrs/*.md']"),
  [`${ROOT}/adrs/HADR-001-content.rules.ts`]: 'export default {};\n',
  [`${ROOT}/adrs/HADR-001-content.rules.test.ts`]: 'export {};\n',
  [`${ROOT}/adrs/HADR-002-plain.md`]: markdown('HADR-002', 'Plain', '[]'),
  [`${ROOT}/adrs/HMOD-001-layout.md`]: markdown('HMOD-001', 'Layout', "['src/**']"),
};

const CORE_FILES = [
  '.archgate/adrs/HADR-001-content.md',
  '.archgate/adrs/HADR-001-content.rules.ts',
  '.archgate/adrs/HADR-001-content.rules.test.ts',
  '.archgate/adrs/HADR-002-plain.md',
  '.archgate/rules.d.ts',
];
const CORE_LINK = '/project/.claude/rules/hadr-001-content.md';

interface Answer {
  code: Outcome;
  out: string;
  err: string;
  ports: ReturnType<typeof memoryPorts>;
}

async function runAt(ports: Answer['ports'], cwd: AbsolutePath, argv: string[]): Promise<Answer> {
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand(ports).run(argv, io, placeAt(cwd));
  return { code, out, err, ports };
}

const GIT_MARKER = { '/project/.git': 'gitdir: elsewhere' };

const projectPorts = (seed: MemorySeed = {}) =>
  memoryPorts({ assets: PACKS, ...seed, files: { ...GIT_MARKER, ...seed.files } });

const run = (argv: string[], seed: MemorySeed = {}, ports = projectPorts(seed)) => runAt(ports, CWD, argv);

const WITH_PROJECT = { '/project/.archgate/adrs/ARCH-001-ours.md': 'our decision' };

const textAt = (outcome: Answer, path: string): string | undefined => {
  const read = outcome.ports.fs.read(`${CWD}/${path}` as AbsolutePath);
  return read.kind === 'text' ? read.text : undefined;
};

describe('success cases', () => {
  describe('adr sync', () => {
    it('writes the required packs, registers their domain and links the scoped ADR', async () => {
      // ARRANGE
      const argv = ['sync'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect(CORE_FILES.map((path) => textAt(actual, path))).toEqual([
        PACKS[`${ROOT}/adrs/HADR-001-content.md`],
        PACKS[`${ROOT}/adrs/HADR-001-content.rules.ts`],
        PACKS[`${ROOT}/adrs/HADR-001-content.rules.test.ts`],
        PACKS[`${ROOT}/adrs/HADR-002-plain.md`],
        PACKS[`${ROOT}/rules.d.ts`],
      ]);
      expect(JSON.parse(textAt(actual, '.archgate/config.json') ?? '')).toEqual({ domains: { 'harness-adr': 'HADR' } });
      expect(actual.ports.fs.realPath(CORE_LINK as AbsolutePath)).toBe('/project/.archgate/adrs/HADR-001-content.md');
      expect(actual.ports.fs.kindOf(`${CWD}/.claude/rules/hadr-002-plain.md` as AbsolutePath, false)).toBeUndefined();
    });

    it('is idempotent: a second run changes nothing and --check agrees', async () => {
      // ARRANGE
      const first = await run(['sync']);
      // ACT
      const second = await run(['sync'], {}, first.ports);
      const check = await run(['sync', '--check'], {}, first.ports);
      // ASSERT
      expect(second.out).toContain('already in sync');
      expect(check.code).toBe('succeeded');
    });

    it('adds an optional pack named by --pack, with its domain and link', async () => {
      // ARRANGE
      const argv = ['sync', '--pack', 'hmod'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(textAt(actual, '.archgate/adrs/HMOD-001-layout.md')).toBe(PACKS[`${ROOT}/adrs/HMOD-001-layout.md`]);
      expect(JSON.parse(textAt(actual, '.archgate/config.json') ?? '').domains).toEqual(MANIFEST.domains);
      expect(actual.ports.fs.kindOf(`${CWD}/.claude/rules/hmod-001-layout.md` as AbsolutePath, false)).toBe('symlink');
    });

    it('adds an optional pack named by adrPacks in harness.config.json', async () => {
      // ARRANGE
      const seed = { files: { '/project/harness.config.json': '{ "adrPacks": ["hmod"] }' } };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(textAt(actual, '.archgate/adrs/HMOD-001-layout.md')).toBeDefined();
    });

    it('records a pack named by --pack in adrPacks, keeping the rest of harness.config.json as it was', async () => {
      // ARRANGE
      const config = '{\n  "baseBranch": "main",\n  "adrPacks": [],\n  "slots": "off"\n}\n';
      const seed = { files: { '/project/harness.config.json': config } };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], seed);
      // ASSERT
      expect(textAt(actual, 'harness.config.json')).toBe(
        '{\n  "baseBranch": "main",\n  "adrPacks": ["hmod"],\n  "slots": "off"\n}\n',
      );
      expect(actual.out).toContain('recorded the pack choice (hmod) in harness.config.json');
    });

    it('adds adrPacks to a harness.config.json without it, and writes one where there is none', async () => {
      // ARRANGE
      const seeds = [{ files: { '/project/harness.config.json': '{\n  "slots": "off"\n}\n' } }, {}];
      // ACT
      const actual = await Promise.all(seeds.map((seed) => run(['sync', '--pack', 'hmod'], seed)));
      // ASSERT
      expect(actual.map((outcome) => textAt(outcome, 'harness.config.json'))).toEqual([
        '{\n  "slots": "off",\n  "adrPacks": ["hmod"]\n}\n',
        '{\n  "adrPacks": ["hmod"]\n}\n',
      ]);
    });

    it('keeps a pack named once by --pack: the next --check passes and a bare sync keeps its ADR', async () => {
      // ARRANGE
      const first = await run(['sync', '--pack', 'hmod']);
      // ACT
      const check = await run(['sync', '--check'], {}, first.ports);
      const bare = await run(['sync'], {}, first.ports);
      // ASSERT
      expect([check.code, check.err]).toEqual(['succeeded', '']);
      expect(bare.out).toContain('already in sync (core, hmod)');
      expect(textAt(bare, '.archgate/adrs/HMOD-001-layout.md')).toBe(PACKS[`${ROOT}/adrs/HMOD-001-layout.md`]);
    });

    it('drops the domain of a pack adrPacks no longer lists, and keeps every other domain', async () => {
      // ARRANGE
      const seed = {
        files: {
          '/project/harness.config.json': '{"adrPacks":["hmod"]}',
          '/project/.archgate/config.json': '{ "domains": { "architecture": "ARCH" } }',
        },
      };
      const first = await run(['sync'], seed);
      first.ports.fs.write('/project/harness.config.json' as AbsolutePath, '{"adrPacks":[]}');
      // ACT
      const actual = await run(['sync'], {}, first.ports);
      const check = await run(['sync', '--check'], {}, first.ports);
      // ASSERT
      expect(JSON.parse(textAt(actual, '.archgate/config.json') ?? '').domains).toEqual({
        architecture: 'ARCH',
        'harness-adr': 'HADR',
      });
      expect(check.code).toBe('succeeded');
    });

    it('restores a hand-edited ADR', async () => {
      // ARRANGE
      const first = await run(['sync']);
      first.ports.fs.write('/project/.archgate/adrs/HADR-002-plain.md' as AbsolutePath, 'edited by hand');
      // ACT
      const actual = await run(['sync'], {}, first.ports);
      // ASSERT
      expect(textAt(actual, '.archgate/adrs/HADR-002-plain.md')).toBe(PACKS[`${ROOT}/adrs/HADR-002-plain.md`]);
      expect(actual.out).toContain(
        'replaced .archgate/adrs/HADR-002-plain.md (its text differed from the shipped one)',
      );
    });

    it('removes the ADR and link of an optional pack once adrPacks no longer lists it', async () => {
      // ARRANGE
      const config = { files: { '/project/harness.config.json': '{"adrPacks":["hmod"]}' } };
      const first = await run(['sync'], config);
      first.ports.fs.write('/project/harness.config.json' as AbsolutePath, '{"adrPacks":[]}');
      // ACT
      const actual = await run(['sync'], {}, first.ports);
      // ASSERT
      expect(textAt(actual, '.archgate/adrs/HMOD-001-layout.md')).toBeUndefined();
      expect(
        actual.ports.fs.kindOf('/project/.claude/rules/hmod-001-layout.md' as AbsolutePath, false),
      ).toBeUndefined();
      expect(actual.out).toContain('deleted .archgate/adrs/HMOD-001-layout.md');
      expect(textAt(actual, '.archgate/adrs/HADR-001-content.md')).toBeDefined();
    });

    it('retires a dropped pack ADR with its link, and keeps a repo-only ADR and one in a pack domain the packs never shipped', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: {
          '/project/.archgate/adrs/HADR-001-old.md': 'retired',
          '/project/.archgate/adrs/GEN-001-adr.md': 'legacy',
          '/project/.archgate/adrs/ARCH-001-binary.md': 'repo-only',
          '/project/.archgate/adrs/HADR-009-ours.md': 'never shipped',
        },
        symlinks: { '/project/.claude/rules/hadr-001-old.md': '../../.archgate/adrs/HADR-001-old.md' },
      };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(['HADR-001-old.md', 'GEN-001-adr.md'].map((name) => textAt(actual, `.archgate/adrs/${name}`))).toEqual([
        undefined,
        undefined,
      ]);
      expect(actual.ports.fs.kindOf('/project/.claude/rules/hadr-001-old.md' as AbsolutePath, false)).toBeUndefined();
      expect(
        ['ARCH-001-binary.md', 'HADR-009-ours.md'].map((name) => textAt(actual, `.archgate/adrs/${name}`)),
      ).toEqual(['repo-only', 'never shipped']);
    });
  });

  describe('adr sync --check', () => {
    it('exits 0 and writes nothing for a project that matches the packs', async () => {
      // ARRANGE
      const synced = await run(['sync']);
      // ACT
      const actual = await run(['sync', '--check'], {}, synced.ports);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect(actual.out).toContain('matches the packs (core)');
    });
  });

  describe('adr packs list', () => {
    it('lists each pack with its kind, its label and its ADR titles', async () => {
      // ARRANGE
      const argv = ['packs', 'list'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.out).toBe(
        'core (required): Core ADRs\n  HADR-001  Content\n  HADR-002  Plain\nhmod (optional): Module ADRs\n  HMOD-001  Layout\n',
      );
    });
  });

  describe('adr check', () => {
    it('runs archgate check with the base ref, forwards its output and its failure', async () => {
      // ARRANGE
      const respond = () => ({ code: 1, stdout: 'checked\n', stderr: 'violation\n', milliseconds: 0 });
      // ACT
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      const actual = await run(['check', '--base', 'origin/main'], seed);
      // ASSERT
      expect(actual.ports.ran().map(({ command, args }) => [command, ...args])).toEqual([
        ['/bin/archgate', 'check', '--base', 'origin/main', '--output', 'console'],
      ]);
      expect([actual.code, actual.out]).toEqual(['answeredNo', 'checked\n']);
      expect(actual.err.startsWith('violation\n')).toBe(true);
    });

    it('points a person at the ADRs when archgate refuses in the console format', async () => {
      // ARRANGE
      const respond = () => ({ code: 1, stdout: '  x HTEST-002/test-body-aaa\n', stderr: '', milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.err).toContain('.archgate/adrs/');
      expect(actual.err).toContain('--output json');
    });

    it('keeps a refusal whose report mentions --output a refusal, with the ADR hint', async () => {
      // ARRANGE
      const stderr = "warn: run with '--output json' for details\n";
      const respond = () => ({ code: 1, stdout: '  x HTEST-002/test-body-aaa\n', stderr, milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).toContain('.archgate/adrs/');
    });

    it('forwards the machine format untouched, with no hint added', async () => {
      // ARRANGE
      const respond = () => ({ code: 1, stdout: '{"pass":false}\n', stderr: '', milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      // ACT
      const actual = await run(['check', '--output', 'json'], seed);
      // ASSERT
      expect(actual.ports.ran().map(({ args }) => args.slice(-2))).toEqual([['--output', 'json']]);
      expect([actual.code, actual.out, actual.err]).toEqual(['answeredNo', '{"pass":false}\n', '']);
    });

    it.each([
      [0, 'succeeded'],
      [1, 'answeredNo'],
      [2, 'environmentFailed'],
      [127, 'environmentFailed'],
      [null, 'environmentFailed'],
    ])('answers archgate exit %s with the outcome %s', async (archgateCode, expected) => {
      // ARRANGE
      const respond = () => ({ code: archgateCode, stdout: '', stderr: '', milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      // ACT
      const actual = await run(['check', '--output', 'json'], seed);
      // ASSERT
      expect(actual.code).toBe(expected);
    });

    it("runs the project's pinned archgate, not the one on PATH", async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { ...WITH_PROJECT, '/project/node_modules/.bin/archgate': '#!/bin/sh' },
        tools: { archgate: '/usr/local/bin/archgate' },
      };
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.ports.ran().map(({ command }) => command)).toEqual(['/project/node_modules/.bin/archgate']);
    });

    it('checks every ADR over every file when no base is named, and exits 0 when archgate does', async () => {
      // ARRANGE
      const seed: MemorySeed = { files: { ...WITH_PROJECT, '/project/node_modules/.bin/archgate': '#!/bin/sh' } };
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.ports.ran().map(({ command, args }) => [command, ...args])).toEqual([
        ['/project/node_modules/.bin/archgate', 'check', '--base', 'refs/hancrafted/no-base', '--output', 'console'],
      ]);
      expect(actual.code).toBe('succeeded');
    });
  });
});

describe('failure cases', () => {
  describe('adr sync --check', () => {
    it('exits 1 and names every file that differs, without writing', async () => {
      // ARRANGE
      const argv = ['sync', '--check'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).toContain('.archgate/adrs/HADR-001-content.md is missing');
      expect(actual.err).toContain(`${CORE_LINK.replace('/project/', '')} is missing`);
      expect(textAt(actual, '.archgate/adrs/HADR-001-content.md')).toBeUndefined();
    });

    it('exits 1 and names harness.config.json when --pack names a pack adrPacks does not record', async () => {
      // ARRANGE
      const synced = await run(['sync', '--pack', 'hmod']);
      synced.ports.fs.write('/project/harness.config.json' as AbsolutePath, '{"adrPacks":[]}');
      // ACT
      const actual = await run(['sync', '--check', '--pack', 'hmod'], {}, synced.ports);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).toContain('harness.config.json does not record the pack choice (hmod)');
      expect(textAt(actual, 'harness.config.json')).toBe('{"adrPacks":[]}');
    });

    it('exits 1 on a hand-edited ADR', async () => {
      // ARRANGE
      const synced = await run(['sync']);
      synced.ports.fs.write('/project/.archgate/adrs/HADR-001-content.md' as AbsolutePath, 'edited by hand');
      // ACT
      const actual = await run(['sync', '--check'], {}, synced.ports);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).toContain('.archgate/adrs/HADR-001-content.md differs from the pack');
    });

    it('exits 1 on a link that is a copied body', async () => {
      // ARRANGE
      const synced = await run(['sync']);
      synced.ports.fs.remove(CORE_LINK as AbsolutePath);
      synced.ports.fs.write(CORE_LINK as AbsolutePath, 'copied body');
      // ACT
      const actual = await run(['sync', '--check'], {}, synced.ports);
      // ASSERT
      expect(actual.code).toBe('answeredNo');
      expect(actual.err).toContain('.claude/rules/hadr-001-content.md is a file or folder, not a link');
    });
  });

  describe('adr sync', () => {
    it('names a required pack as always synced, apart from an unknown one, and lists the optional packs', async () => {
      // ARRANGE
      const argv = ['sync', '--pack', 'nope', '--pack', 'core'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('unknown optional ADR pack "nope" (optional packs: hmod)');
      expect(actual.err).toContain('"core" is a required ADR pack, which is always synced; name only optional packs');
    });

    it('ends as invalidCall on a config that is not a JSON object', async () => {
      // ARRANGE
      const seed = { files: { '/project/.archgate/config.json': '[]' } };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('.archgate/config.json is not a JSON object');
    });

    it('ends as invalidCall on an adrPacks that is not a list of strings', async () => {
      // ARRANGE
      const seed = { files: { '/project/harness.config.json': '{ "adrPacks": "hmod" }' } };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('adrPacks must be a list of pack ids');
    });

    it('exits 3 when a pack folder holds a file that no pack lists', async () => {
      // ARRANGE
      const assets = { ...PACKS, [`${ROOT}/adrs/HCODE-007-stray.md`]: 'stray' };
      // ACT
      const actual = await run(['sync'], { assets });
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain('HCODE-007-stray.md');
    });
  });

  describe('adr check', () => {
    it('exits 3 when archgate is installed nowhere', async () => {
      // ARRANGE
      const argv = ['check'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain('archgate is not installed');
    });

    it.each([
      [127, 'archgate ended with the exit code 127'],
      [null, 'archgate was killed'],
    ])('names the reason as JSON too when archgate ends with %s', async (code, reason) => {
      // ARRANGE
      const respond = () => ({ code, stdout: '', stderr: '', milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      // ACT
      const actual = await run(['check', '--output', 'json'], seed);
      // ASSERT
      expect(actual.err).toContain(reason);
    });

    it('exits 3 and names the archgate version that added --output when archgate rejects it, with no ADR hint', async () => {
      // ARRANGE
      const respond = () => ({ code: 1, stdout: '', stderr: "error: unknown option '--output'\n", milliseconds: 0 });
      const seed = { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond };
      const minimumVersion = 'archgate 0.52.0 or newer';
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain(minimumVersion);
      expect(actual.err).not.toContain('.archgate/adrs/');
    });

    it('exits 3 when archgate itself cannot run', async () => {
      // ARRANGE
      const respond = () => ({ code: 127, stdout: '', stderr: 'crashed\n', milliseconds: 0 });
      // ACT
      const actual = await run(['check'], { files: WITH_PROJECT, tools: { archgate: '/bin/archgate' }, respond });
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
    });

    it('exits 3 with the hancrafted way to set up a project, not archgate init, when there is no .archgate', async () => {
      // ARRANGE
      const seed = { tools: { archgate: '/bin/archgate' } };
      // ACT
      const actual = await run(['check'], seed);
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain("run 'hancrafted init'");
      expect(actual.err).toContain("'hancrafted adr sync'");
      expect(actual.err).not.toContain('archgate init');
      expect(actual.ports.ran()).toEqual([]);
    });
  });

  describe('adr sync from a folder inside a project', () => {
    const INSIDE = '/project/packages/foo' as AbsolutePath;
    const PROJECT = { files: { '/project/.git': 'gitdir: elsewhere' } };

    it.each([['sync'], ['sync', '--check']])(
      'exits 2 for adr %s, names the project root and writes nothing',
      async (...argv) => {
        // ARRANGE
        const ports = memoryPorts({ assets: PACKS, ...PROJECT });
        // ACT
        const actual = await runAt(ports, INSIDE, argv);
        // ASSERT
        expect(actual.code).toBe('invalidCall');
        expect(actual.err).toContain('is inside the project at /project');
        expect(ports.fs.kindOf('/project/packages/foo/.archgate' as AbsolutePath, false)).toBeUndefined();
        expect(ports.fs.kindOf('/project/packages/foo/.claude' as AbsolutePath, false)).toBeUndefined();
      },
    );
  });

  describe('adr sync in a folder that is no project', () => {
    it.each([['sync'], ['sync', '--check']])(
      'exits 2 for adr %s, names the folder and the markers it lacks, and writes nothing',
      async (...argv) => {
        // ARRANGE
        const ports = memoryPorts({ assets: PACKS });
        // ACT
        const actual = await runAt(ports, CWD, argv);
        // ASSERT
        expect(actual.code).toBe('invalidCall');
        expect(actual.err).toContain('/project is not a project: it has no .git, .archgate or harness.config.json');
        expect(actual.err).toContain("run 'hancrafted init'");
        expect(ports.fs.list(CWD)).toBeUndefined();
      },
    );
  });

  describe('usage', () => {
    it('exits 2 with the usage for an unknown subcommand', async () => {
      // ARRANGE
      const argv = ['nope'];
      // ACT
      const actual = await run(argv);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('usage: hancrafted adr');
    });
  });
});

describe('edge cases', () => {
  describe('adr --help', () => {
    it.each([[['--help']], [['-h']], [['sync', '--help']], [['check', '--base', 'x', '-h']]])(
      'prints the usage to stdout and exits 0 for %j',
      async (argv) => {
        // ARRANGE
        const expected = 'usage: hancrafted adr';
        // ACT
        const actual = await run(argv);
        // ASSERT
        expect([actual.code, actual.err, actual.out.startsWith(expected)]).toEqual(['succeeded', '', true]);
        expect(actual.out).toContain('adrPacks');
        expect(actual.out).toContain('--base <ref> judges an ADR only when a file in its scope changed since that ref');
      },
    );
  });

  describe('adr sync in a folder that is a project of its own', () => {
    it.each(['.archgate/config.json', '.git', 'harness.config.json'])(
      'runs where the folder holds %s',
      async (path) => {
        // ARRANGE
        const inside = '/project/packages/foo' as AbsolutePath;
        const files = { '/project/.git': 'gitdir: elsewhere', [`${inside}/${path}`]: '{}' };
        const ports = memoryPorts({ assets: PACKS, files });
        // ACT
        const actual = await runAt(ports, inside, ['sync']);
        // ASSERT
        expect(actual.code).toBe('succeeded');
      },
    );
  });

  describe('adr sync', () => {
    it('keeps the other keys of an existing config and an already registered domain', async () => {
      // ARRANGE
      const config =
        '{\n  "domains": { "harness-adr": "HADR", "architecture": "ARCH" },\n  "baseBranch": "origin/main"\n}\n';
      const seed = { files: { '/project/.archgate/config.json': config } };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(textAt(actual, '.archgate/config.json')).toBe(config);
    });

    it('keeps the domain of a dropped pack while an ADR of the project still carries its prefix', async () => {
      // ARRANGE
      const seed = {
        files: {
          '/project/harness.config.json': '{"adrPacks":["hmod"]}',
          '/project/.archgate/adrs/HMOD-009-ours.md': 'ours',
        },
      };
      const first = await run(['sync'], seed);
      first.ports.fs.write('/project/harness.config.json' as AbsolutePath, '{"adrPacks":[]}');
      // ACT
      const actual = await run(['sync'], {}, first.ports);
      // ASSERT
      expect(JSON.parse(textAt(actual, '.archgate/config.json') ?? '').domains).toEqual(MANIFEST.domains);
      expect(textAt(actual, '.archgate/adrs/HMOD-009-ours.md')).toBe('ours');
    });

    it('leaves harness.config.json alone when adrPacks already lists the pack --pack names', async () => {
      // ARRANGE
      const config = '{ "adrPacks": [ "hmod" ] }';
      const seed = { files: { '/project/harness.config.json': config } };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], seed);
      // ASSERT
      expect(textAt(actual, 'harness.config.json')).toBe(config);
      expect(actual.out).not.toContain('harness.config.json');
    });

    it('replaces a link that points at another ADR', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { '/project/.archgate/adrs/HADR-002-plain.md': 'other' },
        symlinks: { [CORE_LINK]: '../../.archgate/adrs/HADR-002-plain.md' },
      };
      // ACT
      const actual = await run(['sync'], seed);
      // ASSERT
      expect(actual.ports.fs.realPath(CORE_LINK as AbsolutePath)).toBe('/project/.archgate/adrs/HADR-001-content.md');
    });
  });
});
