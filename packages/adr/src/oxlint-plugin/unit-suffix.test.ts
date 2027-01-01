import { describe, expect, it } from 'vitest';

import { linesAt, messagesAt, projectLinter } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const RULE = 'unit-suffix-in-full';
const UNIT = { milliseconds: 'Ms', seconds: 'Sec', minutes: 'Min', pixels: 'Px', hertz: 'Hz' };

const SOUND = {
  'full-word.ts': 'export const retryDelayMilliseconds = 5;\n',
  'upper-case.ts': 'export const TIMEOUT_MILLISECONDS = 5;\n',
  'words-that-end-alike.ts': 'export const [items, PARAMS] = [1, 2];\nexport const isAdmin = true;\n',
  'config-keys.ts': 'export interface Limits { minWorkers: number; maxWorkers: number; min: number }\n',
  'text-member.ts': `export interface Box { label${UNIT.pixels}: string }\n`,
  'use-of-a-contract.ts': `declare const event: Record<string, number>;\nexport const gapPixels = event.gap${UNIT.pixels};\n`,
  'comment-and-text.ts': `// fade${UNIT.milliseconds}\nconsole.log('const fade${UNIT.milliseconds} = 1');\n`,
};

const WRONG = {
  'constant.ts': [`export const fade${UNIT.milliseconds} = 5;`, 'Milliseconds'],
  'snake-case.ts': [`export let fade_${UNIT.milliseconds.toLowerCase()} = 5;`, 'Milliseconds'],
  'upper-case.ts': [`export const FADE_${UNIT.milliseconds.toUpperCase()} = 5;`, 'Milliseconds'],
  'after-capitals.ts': [`export const URL${UNIT.milliseconds} = 5;`, 'Milliseconds'],
  'capital-unit.ts': [`export const fade${UNIT.milliseconds.toUpperCase()} = 5;`, 'Milliseconds'],
  'function.ts': [`export function room${UNIT.minutes}() {}`, 'Minutes or Minimum'],
  'parameter.ts': [`export const wait = (delay${UNIT.seconds}: number) => 1;`, 'Seconds'],
  'optional-member.ts': [`export interface Box { width${UNIT.pixels}?: number | undefined }`, 'Pixels'],
  'class-field.ts': [`export class Clock { private rate${UNIT.hertz}: bigint = 1n }`, 'Hertz'],
  'private-field.ts': [`export class Clock { #rate${UNIT.hertz}: number = 1 }`, 'Hertz'],
  'abstract-accessor.ts': [`export abstract class Clock { abstract accessor rate${UNIT.hertz}: number }`, 'Hertz'],
  'accessor.ts': [`export class Clock { accessor rate${UNIT.hertz}: number = 1 }`, 'Hertz'],
  'rest-parameter.ts': [`export const sum = (...waits${UNIT.milliseconds}: number[]) => 1;`, 'Milliseconds'],
  'class.ts': [`export class Wait${UNIT.milliseconds} {}`, 'Milliseconds'],
  'after-a-digit.ts': [`export const wait5${UNIT.milliseconds.toLowerCase()} = 5;`, 'Milliseconds'],
  'table.generated.ts': [`export const fade${UNIT.milliseconds} = 5;`, 'Milliseconds'],
  'tuple.ts': [`export type Span = [start${UNIT.milliseconds}: number];`, 'Milliseconds'],
};

const under = (folder: string, files: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => [`${folder}/${name}`, text]));

const answer = lintProject({
  rules: [RULE],
  files: {
    ...under('sound', SOUND),
    ...under('wrong', Object.fromEntries(Object.entries(WRONG).map(([name, [text]]) => [name, `\n${text}\n`]))),
    'script.mjs': `#!/usr/bin/env node\nconst wait${UNIT.milliseconds} = 1;\n`,
  },
});

describe('success cases', () => {
  it.each(Object.keys(SOUND))('passes %s', (name) => {
    // ARRANGE
    const path = `sound/${name}`;
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe('');
  });
});

describe('failure cases', () => {
  it.each(Object.entries(WRONG))('refuses %s and names the full word', (name, [, fullWord]) => {
    // ARRANGE
    const path = `wrong/${name}`;
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toContain(`spell it in full (${fullWord}) (HCODE-005 [${RULE}])`);
  });
});

describe('edge cases', () => {
  it('counts the line of a shebang', () => {
    // ARRANGE
    const path = 'script.mjs';
    // ACT
    const lines = linesAt(answer, path);
    // ASSERT
    expect(lines).toEqual([2]);
  });
});
