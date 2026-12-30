import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import {
  type Domain,
  DOMAINS,
  ENTRY_POINT_SEEN_FROM_A_DOMAIN,
  FILE_IN_A_SKILL,
  OTHER_SKILL_SEEN_FROM_IT,
  packageName,
  privateSourceOf,
  sourceOf,
} from '../../suites/acceptance/support/places.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const BOUNDARY_FILE = '.fallowrc.json';
const importOf = (target: string): string => `import * as other from '${target}';\nexport const zebra = other;\n`;
const callOf = (name: string): string => `export const zebra = () => ${name}();\n`;
const moveZone = (text: string): string => text.replace(sourceOf('slots', '**'), sourceOf('slots', 'lib/**'));

function widenRule(text: string): string {
  const config = JSON.parse(text) as { boundaries: { rules: { from: string; allow: string[] }[] } };
  for (const { from, allow } of config.boundaries.rules) if (from === 'slots') allow.push('verify');
  return `${JSON.stringify(config, null, 2)}\n`;
}

const DOMAIN_IMPORTS_DOMAIN: readonly (readonly [Domain, Domain])[] = [
  ['eval', 'init'],
  ['init', 'markdown'],
  ['markdown', 'slots'],
  ['slots', 'verify'],
  ['verify', 'adr'],
];

const READS_THE_ADAPTERS = {
  ...Object.fromEntries(DOMAINS.map((domain) => [sourceOf(domain, 'zebra.ts'), importOf(packageName('host'))])),
  [sourceOf('kernel', 'zebra.types.ts')]: importOf(packageName('host')),
};
const LEAVES_ITS_PLACE = {
  ...Object.fromEntries(
    DOMAIN_IMPORTS_DOMAIN.map(([from, to]) => [sourceOf(from, 'zebra.ts'), importOf(packageName(to))]),
  ),
  [sourceOf('slots', 'zebra-private.ts')]: importOf(privateSourceOf('verify')),
  [sourceOf('slots', 'zebra-entry.ts')]: importOf(ENTRY_POINT_SEEN_FROM_A_DOMAIN),
  [FILE_IN_A_SKILL]: importOf(OTHER_SKILL_SEEN_FROM_IT),
};
const IS_NOT_PURE = {
  [sourceOf('slots', 'zebra-clock.pure.ts')]: callOf('Date.now'),
  [sourceOf('slots', 'zebra-date.pure.ts')]: callOf('new Date'),
  [sourceOf('slots', 'zebra-chance.pure.ts')]: callOf('Math.random'),
  [sourceOf('slots', 'zebra-process.pure.ts')]: callOf('process.cwd'),
};

describe('success cases', () => {
  it('accepts the shared contracts in every domain, and every domain in the entry point', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    for (const domain of DOMAINS)
      writeFiles(cwd, {
        [sourceOf(domain, 'zebra.ts')]: importOf(packageName('kernel')),
        [sourceOf('cli', `zebra-${domain}.ts`)]: importOf(packageName(domain)),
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
    editText(cwd, BOUNDARY_FILE, moveZone);

    // ACT
    const generated = runScript('gen:fallowrc', { cwd });

    // ASSERT
    expect(before.status).toBe(0);
    expect(generated.status).toBe(0);
    expect(readText(cwd, BOUNDARY_FILE)).toBe(committed);
  });
});

describe('failure cases', () => {
  it.each<[string, Readonly<Record<string, string>>]>([
    ['imports the adapters to the outside in a domain or in the shared contracts', READS_THE_ADAPTERS],
    ['imports another domain, the entry point or another skill', LEAVES_ITS_PLACE],
    ['reads the clock, chance or the process although it is pure', IS_NOT_PURE],
  ])('names each file that %s', (_label, files) => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, files);

    // ACT
    const outcome = runScript('boundaries', { cwd });
    const unnamed = Object.keys(files).filter((path) => !outcome.stdout.includes(path));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(unnamed).toEqual([]);
  });

  it('refuses two files that import each other', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      [sourceOf('slots', 'zebra-first.ts')]: importOf('./zebra-second.ts'),
      [sourceOf('slots', 'zebra-second.ts')]: importOf('./zebra-first.ts'),
    });

    // ACT
    const outcome = runScript('boundaries', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toMatch(/zebra-(?:first|second)\.ts/);
  });

  it.each([
    ['a zone that names other files', moveZone],
    ['a rule that allows more', widenRule],
  ])('reports a hand edit of %s, names the command that writes the file and changes nothing', (_label, edit) => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, BOUNDARY_FILE, edit);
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
