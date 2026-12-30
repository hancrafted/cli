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
  it('holds no field or value of a project in the skill or in the help', () => {
    // ARRANGE
    const skill = readFileSync(join(PACKAGE, 'assets/triage/SKILL.md'), 'utf8');
    // ACT
    const held = namesOfProjects().filter((name) => asWord(name).test(`${skill}\n${HELP}`));
    // ASSERT
    expect(held).toEqual([]);
  });

  it('holds no field or value of a project as a text in the code', () => {
    // ARRANGE
    const texts = sources().map((file) => [file, readFileSync(join(PACKAGE, 'src', file), 'utf8')] as const);
    // ACT
    const held = namesOfProjects().flatMap((name) =>
      texts.filter(([, text]) => quoted(name).test(text)).map(([file]) => `${name} in ${file}`),
    );
    // ASSERT
    expect(held).toEqual([]);
  });
});

describe('edge cases', () => {
  it('looks through the source files of the package', () => {
    // ARRANGE
    const expected = 'list/rows.pure.ts';
    // ACT
    const files = sources();
    // ASSERT
    expect(files).toContain(expected);
  });
});
