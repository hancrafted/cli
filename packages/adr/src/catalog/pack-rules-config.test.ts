import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import { fakeRuleContext } from '../../packs/rule-context.testing.ts';

interface FakeRule {
  check(ctx: RuleContext): Promise<void>;
}

const ADRS = join(sourceTreeRoot(), 'packages', 'adr', 'packs', 'adrs');
const CONFIG = 'harness.config.json';
const READS_CONFIG = `const CONFIG_FILE = '${CONFIG}';`;

const configRuleFiles = readdirSync(ADRS)
  .filter((name) => name.endsWith('.rules.ts'))
  .filter((name) => readFileSync(join(ADRS, name), 'utf8').includes(READS_CONFIG))
  .sort();

const readsKey = (file: string, key: string): boolean => readFileSync(join(ADRS, file), 'utf8').includes(`raw.${key}`);

async function rulesOf(file: string): Promise<[string, FakeRule][]> {
  const module = (await import(pathToFileURL(join(ADRS, file)).href)) as {
    default: { rules: Record<string, FakeRule> };
  };
  return Object.entries(module.default.rules);
}

async function errorOf(file: string, config: string | undefined): Promise<string[]> {
  const files: Record<string, string> = config === undefined ? {} : { [CONFIG]: config };
  const messages: string[] = [];
  for (const [name, rule] of await rulesOf(file)) {
    try {
      await rule.check(fakeRuleContext(files).ctx);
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
    ['sourceGlobs', '{"sourceGlobs": "src/**/*.ts"}', 10],
    ['sourceGlobs', '{"sourceGlobs": ["src/**/*.ts", 7]}', 10],
    ['jsdocGlobs', '{"jsdocGlobs": [true]}', 1],
    ['adrExemptions', '{"adrExemptions": ["src/**"]}', 10],
  ])('every rules file that reads %s fails on a wrong type for it', async (key, config, readers) => {
    // ARRANGE
    const files = configRuleFiles.filter((file) => readsKey(file, key));
    const expected = `${CONFIG}: "${key}"`;
    // ACT
    const actual = (await Promise.all(files.map((file) => errorOf(file, config)))).flat();
    // ASSERT
    expect(files).toHaveLength(readers);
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
    const files = configRuleFiles.filter((file) => readsKey(file, 'packageGlob'));
    // ACT
    const actual = (await Promise.all(files.map((file) => errorOf(file, '{"packageGlob": []}')))).flat();
    // ASSERT
    expect(files).toHaveLength(3);
    expect(actual.filter((line) => !line.includes(`${CONFIG}: "packageGlob"`))).toEqual([]);
  });

  it.each(['packages/**/src', 'src/pkg-*', 'src/{a,b}', 'src/p?', '!src/a', './'])(
    'every rules file that reads packageGlob rejects the entry %s and names it',
    async (entry) => {
      // ARRANGE
      const files = configRuleFiles.filter((file) => readsKey(file, 'packageGlob'));
      const config = JSON.stringify({ packageGlob: [entry] });
      // ACT
      const actual = (await Promise.all(files.map((file) => errorOf(file, config)))).flat();
      // ASSERT
      expect(actual.filter((line) => !line.includes(`${CONFIG}: "packageGlob" entry "${entry}"`))).toEqual([]);
    },
  );
});
