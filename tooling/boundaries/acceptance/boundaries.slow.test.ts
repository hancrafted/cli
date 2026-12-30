import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const BOUNDARY_FILE = '.fallowrc.json';
const importOf = (target: string): string => `import * as other from '${target}';\nexport const zebra = other;\n`;
const callOf = (name: string): string => `export const zebra = () => ${name}();\n`;

describe('success cases', () => {
  it('accepts the shared contracts in a domain, and a domain in the entry point that puts them together', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      'packages/slots/src/zebra.ts': importOf('@hancrafted/kernel'),
      'packages/cli/src/zebra.ts': importOf('@hancrafted/slots'),
    });

    // ACT
    const outcome = runScript('boundaries', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('accepts the committed boundary file and writes the same text again after a hand edit', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const committed = readText(cwd, BOUNDARY_FILE);
    const before = runScript('gen:fallowrc:check', { cwd });
    editText(cwd, BOUNDARY_FILE, (text) => text.replace('packages/slots/src/**', 'packages/slots/lib/**'));

    // ACT
    const generated = runScript('gen:fallowrc', { cwd });

    // ASSERT
    expect(before.status).toBe(0);
    expect(generated.status).toBe(0);
    expect(readText(cwd, BOUNDARY_FILE)).toBe(committed);
  });
});

describe('failure cases', () => {
  it('names each file with a forbidden import: another domain, its private files, the adapters, the entry point or another skill', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const forbidden = {
      'packages/slots/src/zebra-domain.ts': '@hancrafted/verify',
      'packages/slots/src/zebra-private.ts': '../../verify/src/index.ts',
      'packages/slots/src/zebra-adapter.ts': '@hancrafted/host',
      'packages/slots/src/zebra-entry.ts': '../../cli/src/main.ts',
      'packages/kernel/src/zebra-contract.types.ts': '@hancrafted/host',
      'skills/drive/scripts/zebra-skill.ts': '../../to-review/scripts/prove.ts',
    };
    writeFiles(cwd, Object.fromEntries(Object.entries(forbidden).map(([path, target]) => [path, importOf(target)])));

    // ACT
    const outcome = runScript('boundaries', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of Object.keys(forbidden)) expect(outcome.stdout).toContain(path);
  });

  it('refuses a clock, chance and the process in a pure file', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [clock, chance, ambient] = ['clock', 'chance', 'ambient'].map(
      (name) => `packages/slots/src/zebra-${name}.pure.ts`,
    );
    writeFiles(cwd, {
      [clock]: callOf('Date.now'),
      [chance]: callOf('Math.random'),
      [ambient]: callOf('process.cwd'),
    });

    // ACT
    const outcome = runScript('boundaries', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain(clock);
    expect(outcome.stdout).toContain(chance);
    expect(outcome.stdout).toContain(ambient);
  });

  it('reports a boundary file that was edited by hand, names the command that writes it and changes nothing', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, BOUNDARY_FILE, (text) => text.replace('packages/slots/src/**', 'packages/slots/lib/**'));
    const edited = readText(cwd, BOUNDARY_FILE);

    // ACT
    const outcome = runScript('gen:fallowrc:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain('npm run gen:fallowrc');
    expect(readText(cwd, BOUNDARY_FILE)).toBe(edited);
  });
});

describe('edge cases', () => {
  it('refuses a new package for which no boundary exists yet', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'packages/zebra/src/zebra.ts';
    writeFiles(cwd, { [path]: 'export const zebra = 1;\n' });

    // ACT
    const outcome = runScript('boundaries', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain(path);
  });

  it('reports a boundary file that is missing', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    rmSync(join(cwd, BOUNDARY_FILE));

    // ACT
    const outcome = runScript('gen:fallowrc:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(BOUNDARY_FILE);
  });
});
