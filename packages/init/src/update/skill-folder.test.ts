import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import {
  agentPath,
  collationOf,
  folderPath,
  folderState,
  legacyFolderHash,
  skillFolderHash,
} from './skill-folder.pure.ts';
import { folderStates } from './skill-folders.impure.ts';

const { hash } = memoryPorts();

const sha256 = (data: Uint8Array): string => hash.sha256(data);

const ROOT_ORDER = collationOf({});

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const PLAIN_HASH = '47d8fdf5c7e1f6af3ac3a8a9f25b62a4f8ba44578249cebb6f14eacddd5dd26e';

const LEGACY_HASH = '97dfaf743feac24d7a43fe0c52752b0ec7dd2be064f8987f46db0d5502e53578';

const BINARY_HASH = '9c20f1399f82fddc74f5ff0666a1101e073b1af9c84a1bb6dc5a182b4fb06236';

const LINKED_HASH = '4e24b8d6c6920460b16604730c18591ea256ddf4f9699428863eb0df43491156';

const FILES = [
  ['sub/b.md', bytes('café 😀\n')],
  ['SKILL.md', bytes('line one\r\nline two\n')],
  ['sub/Z.md', bytes('Z')],
] as const;

const LOCALE_FILES = [
  ['å.md', bytes('1')],
  ['ä.md', bytes('2')],
  ['aa.md', bytes('3')],
  ['ö.md', bytes('4')],
  ['o.md', bytes('5')],
  ['z.md', bytes('6')],
  ['SKILL.md', bytes('s')],
  ['skill2.md', bytes('t')],
  ['readme.md', bytes('r')],
  ['Readme.md', bytes('R')],
] as const;

const SWEDISH_LEGACY_HASH = 'b1879e92b434d8270f49908c8da4ad055d22a57f321f21191567e6f1d7900697';

const ROOT_LEGACY_HASH = '88085a506fa4f4d8768e9e0632ec146e63fd80a62c5d5713ea6a4efce13143ef';

const DANISH_LEGACY_HASH = '6422a8d49a7c7d7c067f419157ec4ca9c9a1d2968acd39e834e78c2c161a1325';

const NODE_DEFAULT_ORDER = `
const names = JSON.parse(process.argv[1]);
process.stdout.write(JSON.stringify(names.sort((left, right) => left.localeCompare(right))));
`;

const nodeDefaultOrder = (variables: Record<string, string>, names: readonly string[]): string[] =>
  JSON.parse(
    spawnSync(process.execPath, ['-e', NODE_DEFAULT_ORDER, JSON.stringify(names)], {
      env: { PATH: process.env.PATH ?? '', ...variables },
      encoding: 'utf8',
    }).stdout,
  ) as string[];

const CWD = '/project' as AbsolutePath;

const FOLDER = `${CWD}/.agents/skills/x`;

const SEEDED = {
  [`${FOLDER}/SKILL.md`]: 'line one\r\nline two\n',
  [`${FOLDER}/sub/b.md`]: 'café 😀\n',
  [`${FOLDER}/sub/Z.md`]: 'Z',
  [`${FOLDER}/metadata.json`]: '{"x":1}',
  [`${FOLDER}/.git/HEAD`]: 'x',
  [`${FOLDER}/__pycache__/c.pyc`]: 'p',
  [`${CWD}/outside.md`]: 'outside\n',
};

const LINKS = {
  [`${FOLDER}/link.md`]: 'sub/b.md',
  [`${FOLDER}/out.md`]: '../../../outside.md',
  [`${FOLDER}/dirlink`]: 'sub',
};

const lockOf = (hashes: Map<string, string | undefined>, version1 = false) => ({
  version1,
  skills: new Map([...hashes].map(([name, hash]) => [name, { hash, synced: false }])),
});

const statesOf = (seed: Parameters<typeof memoryPorts>[0], hashes: Map<string, string | undefined>) => {
  const ports = memoryPorts(seed);
  return folderStates({ fs: ports.fs, cwd: CWD, sha256, collation: ROOT_ORDER }, lockOf(hashes), lockOf(hashes));
};

describe('success cases', () => {
  describe('skillFolderHash', () => {
    it('matches the computedHash skills@1.9.1 wrote for the same folder', () => {
      // ARRANGE
      // ACT
      const computed = skillFolderHash(FILES, sha256);
      // ASSERT
      expect(computed).toBe(PLAIN_HASH);
    });

    it('hashes the bytes of a binary file, folding CRLF only where skills@1.9.1 does', () => {
      // ARRANGE
      const files = [
        ['SKILL.md', bytes('x')],
        ['bin.dat', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff])],
        ['crlf.bin', new Uint8Array([0xff, 0x0d, 0x0a, 0xfe])],
      ] as const;
      // ACT
      const computed = skillFolderHash(files, sha256);
      // ASSERT
      expect(computed).toBe(BINARY_HASH);
    });
  });

  describe('folderStates', () => {
    it('reads a folder the way skills@1.9.1 does, without metadata.json, .git and __pycache__', () => {
      // ARRANGE
      const hashes = new Map([['x', PLAIN_HASH]]);
      // ACT
      const states = statesOf({ files: SEEDED }, hashes);
      // ASSERT
      expect(states.get('x')?.state).toBe('tracked');
    });

    it('reads a folder under a version 1 lock by the legacy hash skills@1.9.1 migrates it with', () => {
      // ARRANGE
      const hashes = new Map([['x', LEGACY_HASH]]);
      const ports = memoryPorts({ files: { ...SEEDED, [`${FOLDER}/node_modules/dep/index.js`]: 'x' } });
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: CWD, sha256, collation: ROOT_ORDER },
        lockOf(hashes, true),
        lockOf(hashes, true),
      );
      // ASSERT
      expect(states.get('x')?.state).toBe('tracked');
    });

    it.each([
      ['a name with a space and capitals', 'Deploy Helper', 'deploy-helper'],
      ['a name that differs from its folder only in case', 'Mine', 'mine'],
    ])('reads %s at the folder skills@1.9.1 installs it in', (_name, key, folder) => {
      // ARRANGE
      const ports = memoryPorts({ files: { [`${CWD}/.agents/skills/${folder}/SKILL.md`]: 'my own words\n' } });
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: CWD, sha256, collation: ROOT_ORDER },
        lockOf(new Map([[key, PLAIN_HASH]])),
        lockOf(new Map([[key, PLAIN_HASH]])),
      );
      // ASSERT
      expect(states.get(key)?.state).toBe('modified');
    });

    it.each([
      ['a link out of the folder as present, so the folder is modified', '../../../outside.md', 'modified'],
      ['a dangling link as absent, so the folder is missing', 'nowhere.md', 'missing'],
    ])('reads a SKILL.md that is %s', (_name, target, expected) => {
      // ARRANGE
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'skill-folder-')));
      mkdirSync(join(root, '.agents/skills/x'), { recursive: true });
      writeFileSync(join(root, 'outside.md'), 'outside\n');
      symlinkSync(target, join(root, '.agents/skills/x/SKILL.md'));
      const ports = nodePorts(treeAssets(sourceTreeRoot()));
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: root as AbsolutePath, sha256, collation: ROOT_ORDER },
        lockOf(new Map([['x', 'h']])),
        lockOf(new Map([['x', 'h']])),
      );
      rmSync(root, { recursive: true, force: true });
      // ASSERT
      expect(states.get('x')?.state).toBe(expected);
    });

    it('marks a real folder and a link elsewhere at .claude/skills as edited, and a link to the skill folder as not', () => {
      // ARRANGE
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'skill-folder-')));
      mkdirSync(join(root, '.claude/skills/copy'), { recursive: true });
      mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });
      mkdirSync(join(root, 'mine/own'), { recursive: true });
      mkdirSync(join(root, '.agents/skills/linked'), { recursive: true });
      symlinkSync('../../node_modules/pkg', join(root, '.agents/skills/synced'));
      symlinkSync('../../.agents/skills/synced', join(root, '.claude/skills/synced'));
      symlinkSync('../../mine/own', join(root, '.claude/skills/elsewhere'));
      symlinkSync(join(root, '.agents/skills/linked'), join(root, '.claude/skills/linked'));
      symlinkSync('../../.agents/skills/gone', join(root, '.claude/skills/gone'));
      const ports = nodePorts(treeAssets(sourceTreeRoot()));
      const skills = new Map([
        ['copy', { hash: 'c', synced: false }],
        ['synced', { hash: 's', synced: true }],
        ['elsewhere', { hash: 'e', synced: false }],
        ['linked', { hash: 'l', synced: false }],
        ['gone', { hash: 'g', synced: false }],
      ]);
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: root as AbsolutePath, sha256, collation: ROOT_ORDER },
        { version1: false, skills },
        { version1: false, skills },
      );
      rmSync(root, { recursive: true, force: true });
      // ASSERT
      expect(Object.fromEntries([...states].map(([name, { agentEdited }]) => [name, agentEdited]))).toEqual({
        copy: true,
        synced: false,
        elsewhere: true,
        linked: false,
        gone: false,
      });
      expect(states.get('synced')).toEqual({ state: 'tracked', written: 'tracked', synced: true, agentEdited: false });
    });
  });
});

describe('failure cases', () => {
  describe('folderState', () => {
    it.each([
      [
        'an edited file',
        [['SKILL.md', bytes('line one\nline 2\n')], ...FILES.slice(0, 1), ...FILES.slice(2)],
        PLAIN_HASH,
      ],
      ['an added file', [...FILES, ['extra.md', bytes('')]], PLAIN_HASH],
      ['no recorded hash', FILES, undefined],
      ['an empty recorded hash', FILES, ''],
    ] as const)('reads %s as modified', (_name, files, recorded) => {
      // ARRANGE
      // ACT
      const state = folderState(files, recorded, sha256);
      // ASSERT
      expect(state).toBe('modified');
    });

    it('reads no folder as missing', () => {
      // ARRANGE
      // ACT
      const state = folderState(undefined, PLAIN_HASH, sha256);
      // ASSERT
      expect(state).toBe('missing');
    });
  });

  describe('folderStates', () => {
    it('reads a folder without SKILL.md as missing when it holds no hashed file', () => {
      // ARRANGE
      const hashes = new Map([['x', PLAIN_HASH]]);
      // ACT
      const states = statesOf({ files: { [`${FOLDER}/metadata.json`]: '{}' } }, hashes);
      // ASSERT
      expect(states.get('x')?.state).toBe('missing');
    });

    it('reads a folder without SKILL.md that still holds a file as modified, since a restore deletes it', () => {
      // ARRANGE
      const hashes = new Map([['x', PLAIN_HASH]]);
      // ACT
      const states = statesOf({ files: { [`${FOLDER}/NOTES.md`]: 'mine' } }, hashes);
      // ASSERT
      expect(states.get('x')?.state).toBe('modified');
    });

    it('reads a folder under a version 1 lock as modified when the legacy hash differs, as the skills@1.9.1 migration does', () => {
      // ARRANGE
      const ports = memoryPorts({ files: { ...SEEDED, [`${FOLDER}/sub/Z.md`]: 'my own words' } });
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: CWD, sha256, collation: ROOT_ORDER },
        lockOf(new Map([['x', LEGACY_HASH]]), true),
        lockOf(new Map([['x', LEGACY_HASH]]), true),
      );
      // ASSERT
      expect(states.get('x')?.state).toBe('modified');
    });
  });
});

describe('edge cases', () => {
  describe('folderPath and agentPath', () => {
    it.each([
      ['Deploy Helper', 'deploy-helper'],
      ['Ask-Matt', 'ask-matt'],
      ['..', 'unnamed-skill'],
      ['a/b', 'a-b'],
      ['_x.', '_x'],
      ['  ', 'unnamed-skill'],
      ['Ünïcode Skill', 'n-code-skill'],
      ['.hidden', 'hidden'],
      ['my_skill.v2', 'my_skill.v2'],
      ['--a--', 'a'],
      [`${'x'.repeat(250)}YYYYYYYYYY`, `${'x'.repeat(250)}yyyyy`],
    ])('names the folder of lock key %j as skills@1.9.1 sanitizeName does', (key, folder) => {
      // ARRANGE
      // ACT
      const paths = [folderPath(key), agentPath(key)];
      // ASSERT
      expect(paths).toEqual([`.agents/skills/${folder}`, `.claude/skills/${folder}`]);
    });
  });

  describe('legacyFolderHash', () => {
    it.each([
      [{ LANG: 'sv_SE.UTF-8' }, SWEDISH_LEGACY_HASH],
      [{ LANG: 'C' }, ROOT_LEGACY_HASH],
      [{ LC_ALL: 'C', LANG: 'sv_SE.UTF-8' }, ROOT_LEGACY_HASH],
      [{}, ROOT_LEGACY_HASH],
      [{ LC_ALL: 'da_DK.UTF-8', LANG: 'sv_SE.UTF-8' }, DANISH_LEGACY_HASH],
    ])('sorts by the locale node gives skills@1.9.1 under %j', (variables, expected) => {
      // ARRANGE
      const collation = collationOf(variables);
      // ACT
      const legacy = legacyFolderHash(LOCALE_FILES, sha256, collation);
      // ASSERT
      expect(legacy).toBe(expected);
    });
  });

  describe('collationOf', () => {
    it.each([
      [{ LANG: 'sv_SE.UTF-8' }],
      [{ LC_MESSAGES: 'sv_SE.UTF-8', LANG: 'en_US.UTF-8' }],
      [{ LC_ALL: 'en_US.UTF-8', LANG: 'sv_SE.UTF-8' }],
      [{ LC_ALL: '', LANG: 'sv_SE.UTF-8' }],
      [{ LC_COLLATE: 'sv_SE.UTF-8' }],
      [{ LANG: 'da_DK.UTF-8' }],
      [{ LANG: 'mt_MT' }],
      [{ LANG: 'tr_TR.UTF-8' }],
      [{ LANG: 'cs_CZ.ISO8859-2' }],
      [{ LANG: 'de_DE@euro' }],
      [{ LANG: 'C.UTF-8' }],
      [{ LANG: 'POSIX' }],
      [{ LANG: 'xx' }],
      [{ LANG: 'foo bar' }],
      [{ LANG: 'sv_SE_traditional' }],
      [{ LANG: 'sv__SE' }],
      [{ LANG: 'zh_Hans_CN' }],
      [{ LANG: 'en_US_POSIX' }],
      [{ LANG: 'a1' }],
      [{ LANG: 'de-u-co-phonebk' }],
      [{ LANG: 'de_DE-u-co-phonebk' }],
      [{ LANG: 'da-u-kf-lower' }],
      [{ LANG: 'en-u-kf-upper' }],
      [{ LANG: 'en_US-u-kn-true' }],
      [{ LANG: 'sv-u-co-reformed-kf-upper' }],
      [{ LANG: 'de-u-co' }],
      [{ LANG: 'yue_HK.UTF-8' }],
      [{ LANG: 'yue_CN' }],
      [{ LANG: 'yue_Hans_HK' }],
    ])('orders file names as node does by default under %j', (variables) => {
      // ARRANGE
      const extra = [
        'ch.md',
        'cz.md',
        'h.md',
        'ı.md',
        'i.md',
        'İ.md',
        'ß.md',
        'ae.md',
        '10.md',
        '9.md',
        '中.md',
        '文.md',
      ];
      const names = [...LOCALE_FILES.map(([name]) => name), ...extra];
      const expected = nodeDefaultOrder(variables, names);
      const { locale, caseFirst } = collationOf(variables);
      // ACT
      const sorted = names.toSorted((left, right) => left.localeCompare(right, locale, { caseFirst }));
      // ASSERT
      expect(sorted).toEqual(expected);
    });
  });

  describe('skillFolderHash', () => {
    it('hashes a backslash in a file name as a slash, as skills@1.9.1 does', () => {
      // ARRANGE
      const body = bytes('bs');
      // ACT
      const backslashed = skillFolderHash([['a\\b.md', body]], sha256);
      // ASSERT
      expect(backslashed).toBe(skillFolderHash([['a/b.md', body]], sha256));
    });
  });

  describe('folderStates', () => {
    it('skips a folder named metadata.json, as skills@1.9.1 does', () => {
      // ARRANGE
      const { [`${FOLDER}/metadata.json`]: _file, ...files } = SEEDED;
      const hashes = new Map([['x', PLAIN_HASH]]);
      // ACT
      const states = statesOf({ files: { ...files, [`${FOLDER}/metadata.json/inner.md`]: 'x' } }, hashes);
      // ASSERT
      expect(states.get('x')?.state).toBe('tracked');
    });

    it('follows links inside the folder and skips links that leave it, as skills@1.9.1 does', () => {
      // ARRANGE
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'skill-folder-')));
      const at = (path: string): string => join(root, path.slice(CWD.length));
      for (const [path, text] of Object.entries(SEEDED)) {
        mkdirSync(dirname(at(path)), { recursive: true });
        writeFileSync(at(path), text);
      }
      for (const [path, target] of Object.entries(LINKS)) symlinkSync(target, at(path));
      const ports = nodePorts(treeAssets(sourceTreeRoot()));
      // ACT
      const states = folderStates(
        { fs: ports.fs, cwd: root as AbsolutePath, sha256, collation: ROOT_ORDER },
        lockOf(new Map([['x', LINKED_HASH]])),
        lockOf(new Map([['x', LINKED_HASH]])),
      );
      rmSync(root, { recursive: true, force: true });
      // ASSERT
      expect(states.get('x')?.state).toBe('tracked');
    });
  });
});
