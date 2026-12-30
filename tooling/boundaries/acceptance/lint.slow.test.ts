import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { DOMAINS, sourceOf, suiteOf } from '../../suites/acceptance/support/places.ts';
import { repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const READS_A_FILE = "import { readFileSync } from 'node:fs';\n\nexport const zebra = readFileSync;\n";

describe('success cases', () => {
  it('accepts a Node builtin in the adapters to the outside, and a pure path function in a domain', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const files = {
      [sourceOf('host', 'zebra.ts')]: READS_A_FILE,
      [sourceOf('slots', 'zebra.ts')]: "import { join } from 'node:path';\n\nexport const zebra = join('a', 'b');\n",
    };
    writeFiles(cwd, files);

    // ACT
    const outcome = runScript('lint', { cwd, args: Object.keys(files) });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('names each file of a domain that reaches the outside past the adapters, also behind another name', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const files = {
      ...Object.fromEntries(DOMAINS.map((domain) => [sourceOf(domain, 'zebra-builtin.ts'), READS_A_FILE])),
      ...Object.fromEntries(
        DOMAINS.map((domain) => [
          sourceOf(domain, 'zebra-process.ts'),
          'export const zebra = (): string => process.cwd();\n',
        ]),
      ),
      [sourceOf('slots', 'zebra-renamed-process.ts')]:
        'const everything = globalThis;\n\nexport const zebra = (): string => everything.process.cwd();\n',
      [sourceOf('slots', 'zebra-renamed-resolve.ts')]:
        "import { posix } from 'node:path';\n\nexport const zebra = posix.resolve('a');\n",
    };
    writeFiles(cwd, files);

    // ACT
    const outcome = runScript('lint', { cwd, args: Object.keys(files) });
    const unnamed = Object.keys(files).filter((path) => !outcome.stdout.includes(path));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(unnamed).toEqual([]);
  });
});

describe('edge cases', () => {
  it('refuses private sources in an Acceptance suite, also when the suite belongs to that package', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = suiteOf('slots', 'zebra.test.ts');
    writeFiles(cwd, { [path]: "import * as own from '../src/index.ts';\n\nexport const zebra = own;\n" });

    // ACT
    const outcome = runScript('lint', { cwd, args: [path] });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain(path);
  });
});
