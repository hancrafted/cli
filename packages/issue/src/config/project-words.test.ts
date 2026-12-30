import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { HELP } from '../command/args.pure.ts';
import { parseConfig } from './parse-config.pure.ts';

const PACKAGE = join(sourceTreeRoot(), 'packages/issue');

const EXAMPLE = join(PACKAGE, 'examples/bakery/issue-triage.config.yaml');

const CONFIGS = [join(sourceTreeRoot(), 'issue-triage.config.yaml'), EXAMPLE];

const WORDS_OF_THE_TOOL: readonly string[] = ['issue', 'type'];

const PROMPTS = ['triage-evidence.md'];

const TICKET_SKILL = join(sourceTreeRoot(), 'skills/triage-ticket');

const REFERENCES = ['label-ticket.md'];

const SKILLS = [
  ...PROMPTS.map((name) => join(PACKAGE, 'assets/prompts', name)),
  join(TICKET_SKILL, 'SKILL.md'),
  ...REFERENCES.map((name) => join(TICKET_SKILL, 'references', name)),
];

const WORDS_OF_THE_RULE_FOR_READY = [
  'bug in config/outcome-problems.pure.ts',
  'bug in evidence/facts.pure.ts',
  'security in evidence/facts.pure.ts',
];

function read(file: string) {
  const parsed = parseConfig(parse(readFileSync(file, 'utf8')));
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('; '));
  return parsed.config;
}

const namesOfProjects = (): readonly string[] =>
  CONFIGS.flatMap((file) =>
    Object.entries(read(file).fields).flatMap(([name, { values }]) => [name, ...Object.keys(values)]),
  ).filter((name) => !WORDS_OF_THE_TOOL.includes(name));

const sources = (): readonly string[] =>
  readdirSync(join(PACKAGE, 'src'), { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && !/(^|\/)(fixtures|testing)\//.test(file),
  );

const asWord = (name: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}_])${name}(?![\\p{L}\\p{N}_])`, 'iu');

const quoted = (name: string): RegExp => new RegExp(`(['"\`])${name}\\1`);

describe('success cases', () => {
  it('reads the config of the example project', () => {
    // ARRANGE
    const expected = ['priority', 'team'];
    // ACT
    const config = read(EXAMPLE);
    // ASSERT
    expect(config.list).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('holds no field or value of a project in a skill or in the help', () => {
    // ARRANGE
    const skills = SKILLS.map((file) => readFileSync(file, 'utf8'));
    const texts = [...skills, HELP].join('\n');
    // ACT
    const held = namesOfProjects().filter((name) => asWord(name).test(texts));
    // ASSERT
    expect(held).toEqual([]);
  });

  it('holds no field or value of a project as a text in the code, except in the rule for ready', () => {
    // ARRANGE
    const texts = sources().map((file) => [file, readFileSync(join(PACKAGE, 'src', file), 'utf8')] as const);
    // ACT
    const held = namesOfProjects().flatMap((name) =>
      texts.filter(([, text]) => quoted(name).test(text)).map(([file]) => `${name} in ${file}`),
    );
    // ASSERT
    expect(held.toSorted()).toEqual(WORDS_OF_THE_RULE_FOR_READY);
  });
});

describe('edge cases', () => {
  it('looks through the source files of the package', () => {
    // ARRANGE
    const expected = ['evidence/conclude.pure.ts', 'list/rows.pure.ts'];
    // ACT
    const files = sources();
    // ASSERT
    expect(files).toEqual(expect.arrayContaining(expected));
  });

  it('looks through every text that the package sends to an agent', () => {
    // ARRANGE
    const expected = [['prompts'], PROMPTS, REFERENCES];
    // ACT
    const folders = [join(PACKAGE, 'assets'), join(PACKAGE, 'assets/prompts'), join(TICKET_SKILL, 'references')];
    const found = folders.map((folder) => readdirSync(folder));
    // ASSERT
    expect(found).toEqual(expected);
  });
});
