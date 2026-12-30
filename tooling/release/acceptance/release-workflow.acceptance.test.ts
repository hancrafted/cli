import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPOSITORY } from '../../acceptance/hancrafted.ts';
import { readText } from '../../acceptance/repository.ts';

const WORKFLOW = readText(REPOSITORY, '.github/workflows/release.yml');
const SCRIPTS = [...WORKFLOW.matchAll(/npm run (?:-s )?([\w:-]+)/g)].map(([, name = '']) => name);
const FILES = [...WORKFLOW.matchAll(/(?:scripts|tooling|packages)\/[\w./-]+\.\w+/g)].map(([path]) => path);

describe('success cases', () => {
  it('runs the gate and publishes the installer', () => {
    // ARRANGE
    const installer = expect.stringMatching(/\/install\.sh$/);

    // ACT
    const named = [...SCRIPTS, ...FILES];

    // ASSERT
    expect(named).toEqual(expect.arrayContaining(['gate', installer]));
  });
});

describe('failure cases', () => {
  it('names no npm script that does not exist', () => {
    // ARRANGE
    const { scripts } = JSON.parse(readText(REPOSITORY, 'package.json')) as { scripts: Record<string, string> };

    // ACT
    const missing = SCRIPTS.filter((name) => scripts[name] === undefined);

    // ASSERT
    expect(missing).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names no file that does not exist', () => {
    // ARRANGE
    const exists = (path: string): boolean => existsSync(join(REPOSITORY, path));

    // ACT
    const missing = FILES.filter((path) => !exists(path));

    // ASSERT
    expect(missing).toEqual([]);
  });
});
