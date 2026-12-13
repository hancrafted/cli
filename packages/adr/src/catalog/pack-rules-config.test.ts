import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

interface FakeRule {
  check(ctx: unknown): Promise<void>;
}

const ADRS = join(sourceTreeRoot(), 'packages', 'adr', 'packs', 'adrs');
const CONFIG = 'harness.config.json';
const READS_CONFIG = `const CONFIG_FILE = '${CONFIG}';`;

const configRuleFiles = readdirSync(ADRS)
  .filter((name) => name.endsWith('.rules.ts'))
  .filter((name) => readFileSync(join(ADRS, name), 'utf8').includes(READS_CONFIG))
  .sort();

const readsPackageGlob = (file: string): boolean => readFileSync(join(ADRS, file), 'utf8').includes('raw.packageGlob');

async function rulesOf(file: string): Promise<[string, FakeRule][]> {
  const module = (await import(pathToFileURL(join(ADRS, file)).href)) as {
    default: { rules: Record<string, FakeRule> };
  };
  return Object.entries(module.default.rules);
}

function fakeContext(files: Record<string, string>) {
  const paths = Object.keys(files);
  return {
    projectRoot: '/repo',
    scopedFiles: paths,
    changedFiles: [],
    glob: async (pattern: string) => paths.filter((path) => path === pattern),
    readFile: async (path: string) => {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    readJSON: async (path: string) => {
      if (path in files) return JSON.parse(files[path] ?? '');
      throw new Error(`ENOENT: ${path}`);
    },
    grep: async () => [],
    grepFiles: async () => [],
    report: { violation: () => undefined, warning: () => undefined, info: () => undefined },
  };
}

async function errorOf(file: string, config: string | undefined): Promise<string[]> {
  const files: Record<string, string> = config === undefined ? {} : { [CONFIG]: config };
  const messages: string[] = [];
  for (const [name, rule] of await rulesOf(file)) {
    try {
      await rule.check(fakeContext(files));
      messages.push(`${name}: passed`);
    } catch (error) {
      messages.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return messages;
}

describe('success cases', () => {
  it('finds the ten shipped rules files that read harness.config.json', () => {
    // ARRANGE
    const expected = 10;
    // ACT
    const actual = configRuleFiles.length;
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each(configRuleFiles)('%s runs on its defaults when harness.config.json is missing', async (file) => {
    // ARRANGE
    const missing = undefined;
    // ACT
    const actual = await errorOf(file, missing);
    // ASSERT
    expect(actual.every((line) => line.endsWith(': passed'))).toBe(true);
  });
});

describe('failure cases', () => {
  it.each(configRuleFiles)('%s fails on a harness.config.json that does not parse', async (file) => {
    // ARRANGE
    const malformed = '{"sourceGlobs": ["src/**/*.ts"],}';
    // ACT
    const actual = await errorOf(file, malformed);
    // ASSERT
    expect(actual.every((line) => line.includes(`${CONFIG}: `) && !line.endsWith(': passed'))).toBe(true);
  });

  it.each(configRuleFiles)('%s fails on a harness.config.json that is not an object', async (file) => {
    // ARRANGE
    const list = '["src/**/*.ts"]';
    // ACT
    const actual = await errorOf(file, list);
    // ASSERT
    expect(actual.every((line) => line.includes(`${CONFIG}: expected a JSON object`))).toBe(true);
  });

  it.each([
    ['sourceGlobs', '{"sourceGlobs": "src/**/*.ts"}'],
    ['sourceGlobs', '{"sourceGlobs": ["src/**/*.ts", 7]}'],
    ['jsdocGlobs', '{"jsdocGlobs": [true]}'],
    ['adrExemptions', '{"adrExemptions": ["src/**"]}'],
  ])('every rules file fails on a wrong type for %s', async (key, config) => {
    // ARRANGE
    const expected = `${CONFIG}: "${key}"`;
    // ACT
    const actual = (await Promise.all(configRuleFiles.map((file) => errorOf(file, config)))).flat();
    // ASSERT
    expect(actual.filter((line) => !line.includes(expected))).toEqual([]);
  });
});

describe('edge cases', () => {
  it('every rules file fails on an exemption list for its own ADR that is not a list of strings', async () => {
    // ARRANGE
    const ids = configRuleFiles.map((file) => /^([A-Z]+-\d{3})/.exec(file)?.[1] ?? file);
    const config = JSON.stringify({ adrExemptions: Object.fromEntries(ids.map((id) => [id, 'src/legacy/**'])) });
    // ACT
    const actual = (await Promise.all(configRuleFiles.map((file) => errorOf(file, config)))).flat();
    // ASSERT
    expect(actual.filter((line) => !line.includes(`${CONFIG}: "adrExemptions`))).toEqual([]);
  });

  it('every rules file that reads packageGlob fails on a packageGlob that is neither a folder glob nor a list of them', async () => {
    // ARRANGE
    const files = configRuleFiles.filter(readsPackageGlob);
    // ACT
    const actual = (await Promise.all(files.map((file) => errorOf(file, '{"packageGlob": []}')))).flat();
    // ASSERT
    expect(files).toHaveLength(3);
    expect(actual.filter((line) => !line.includes(`${CONFIG}: "packageGlob"`))).toEqual([]);
  });
});
