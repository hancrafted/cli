import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

describe('success cases', () => {
  it('accepts a Node builtin in the adapters to the outside, and a pure path function in a domain', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const adapter = 'packages/host/src/zebra.ts';
    const domain = 'packages/slots/src/zebra.ts';
    writeFiles(cwd, {
      [adapter]: "import { readFileSync } from 'node:fs';\n\nexport const zebra = readFileSync;\n",
      [domain]: "import { join } from 'node:path';\n\nexport const zebra = join('a', 'b');\n",
    });

    // ACT
    const outcome = runScript('lint', { cwd, args: [adapter, domain] });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('names each file of a domain that reaches the outside past the adapters, also behind another name', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const files = {
      'packages/slots/src/zebra-builtin.ts':
        "import { readFileSync } from 'node:fs';\n\nexport const zebra = readFileSync;\n",
      'packages/slots/src/zebra-process.ts': 'export const zebra = (): string => process.cwd();\n',
      'packages/slots/src/zebra-renamed-process.ts':
        'const everything = globalThis;\n\nexport const zebra = (): string => everything.process.cwd();\n',
      'packages/slots/src/zebra-renamed-resolve.ts':
        "import { posix } from 'node:path';\n\nexport const zebra = posix.resolve('a');\n",
    };
    writeFiles(cwd, files);

    // ACT
    const outcome = runScript('lint', { cwd, args: Object.keys(files) });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of Object.keys(files)) expect(outcome.stdout).toContain(path);
  });
});

describe('edge cases', () => {
  it('refuses private sources in an Acceptance suite, also when the suite belongs to that package', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'packages/slots/acceptance/zebra.test.ts';
    writeFiles(cwd, { [path]: "import * as own from '../src/index.ts';\n\nexport const zebra = own;\n" });

    // ACT
    const outcome = runScript('lint', { cwd, args: [path] });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain(path);
  });
});
