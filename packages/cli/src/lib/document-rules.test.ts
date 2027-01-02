import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { compose } from './compose.impure.ts';
import { execute } from './execute.impure.ts';

const cwd = '/project' as AbsolutePath;
const CONFIG = `${cwd}/hancrafted.config.yaml`;
const STORE = 'docs/agents/skill-home/learnings/drive';
const NOTE = `has no rules for ${STORE}/`;

const ANSWERS_OF_GIT: Readonly<Record<string, string>> = { '--is-inside-work-tree': 'true', '--git-dir': '.git' };

function projectWith(config: string) {
  const memory = memoryPorts({
    files: { [CONFIG]: config, [`${cwd}/package.json`]: '{}' },
    respond: ({ args }) => ({
      code: 0,
      stderr: '',
      milliseconds: 0,
      stdout: args[0] === 'check-ref-format' ? args[2] : (ANSWERS_OF_GIT[args[1]] ?? ''),
    }),
  });
  const ports = { ...memory, assets: treeAssets(sourceTreeRoot()) };
  const printed: string[] = [];
  const io = { out: (text: string) => printed.push(text), err: (text: string) => printed.push(text), readStdin };
  const run = (...argv: string[]) =>
    execute(argv, { cwd, fs: ports.fs, io, commandsWith: (s) => compose(ports, cwd, s), useExitCodes: () => {} });
  const content = () => ports.fs.read(CONFIG as AbsolutePath);
  const text = (): string => {
    const read = content();
    return read.kind === 'text' ? read.text : '';
  };
  return { run, text, printed: () => printed.join('') };
}

const readStdin = async (): Promise<string> => '';

const OWN = 'project: { baseBranch: main } # ours';

describe('success cases', () => {
  it.each([
    ['a config without a section for documents', `${OWN}\n`],
    ['a config without a last line break', OWN],
    ['a config with Windows line breaks', `# ours\r\n${OWN}\r\n`],
    ['a config that holds only a comment', '# ours\n'],
  ])('adds rules that work at once to %s', async (_name, before) => {
    // ARRANGE
    const project = projectWith(before);
    // ACT
    const outcomes = [await project.run('init', '--integrations=markdown'), await project.run('verify', '--status')];
    // ASSERT
    expect(outcomes).toEqual(['succeeded', 'succeeded']);
    expect(project.text()).toContain('# ours');
    expect(project.text().replaceAll('\r\n', '').includes('\n')).toBe(!before.includes('\r\n'));
    expect(parse(project.text())).toMatchObject({ markdown: { frontmatter: { rules: expect.any(Array) } } });
  });
});

describe('failure cases', () => {
  it('writes nothing into a config in braces and says what to do', async () => {
    // ARRANGE
    const before = '{ project: { baseBranch: main } }\n';
    const project = projectWith(before);
    // ACT
    const outcome = await project.run('init', '--integrations=markdown');
    // ASSERT
    expect(outcome).toBe('invalidCall');
    expect(project.printed()).toContain('write each section at the start of its own line');
    expect(project.text()).toBe(before);
  });
});

describe('edge cases', () => {
  const rule = (folder: string) =>
    `{ ruleId: of-${folder.length}, intent: Ours, folders: [${folder}], fields: { title: { presence: required } } }`;
  const ownRules = (...folders: string[]) =>
    `markdown: { frontmatter: { rules: [${folders.map((folder) => rule(folder)).join(', ')}] } } # ours`;

  it.each([
    ['names the missing rules with the lines to add', ['docs/'], true],
    ['names them also when only one of the two folders has a rule', [`${STORE}/records/`], true],
    ['says nothing when the store has its rules', [`${STORE}/records/`, `${STORE}/failure-modes/`], false],
  ])('leaves own rules as they are and %s', async (_name, folders, expected) => {
    // ARRANGE
    const before = ownRules(...folders);
    const project = projectWith(`${before}\n`);
    // ACT
    await project.run('init', '--integrations=markdown,skills', '--dry-run');
    await project.run('init', '--integrations=markdown');
    // ASSERT
    expect(project.printed().includes(NOTE)).toBe(expected);
    expect(project.printed().includes(`        folders: [${STORE}/failure-modes/]`)).toBe(expected);
    expect(project.text()).toContain(before);
  });
});
