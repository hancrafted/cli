import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/gen-agents.ts');
const REGENERATE = 'npm run gen:agents';
const SHOP = 'packages/shop/docs/index.md';
const SHOP_LINE = '- [Shop](packages/shop/docs/index.md) - Carts and `orders`: open it to sell.';
const PRODUCT = 'docs/vision/product.md';
const SOFTWARE = 'docs/vision/software-architecture.md';
const INFORMATION = 'docs/vision/information-architecture.md';
const SIZE_LIMIT_BYTES = 24_000;

const visionOf = (title: string, ...tenets: string[]): string =>
  `---\ntype: vision\ntitle: ${title}\n---\n\n# ${title}\n\n## Tenets\n${tenets.map((tenet) => `\n### ${tenet}\n\nDo it.\n`).join('')}`;

const VISIONS = {
  [PRODUCT]: visionOf('Product', 'PV-01 · Prove', 'PV-02 · Measure'),
  [SOFTWARE]: visionOf('Software', 'SA-01 · Split'),
  [INFORMATION]: visionOf('Information', 'IA-01 · Point'),
};
const VISIONS_TEXT = `## Product

### Tenets

#### PV-01 · Prove

Do it.

#### PV-02 · Measure

Do it.

## Software

### Tenets

#### SA-01 · Split

Do it.

## Information

### Tenets

#### IA-01 · Point

Do it.
`;
const EMPTY =
  '# Guide\n\nBy hand.\n\n<!-- visions:start -->\n<!-- visions:end -->\n\n<!-- domains:start -->\n<!-- domains:end -->\n\nMore by hand.\n';
const FILLED = EMPTY.replace('visions:start -->\n', `visions:start -->\n\n${VISIONS_TEXT}\n`).replace(
  'domains:start -->\n',
  `domains:start -->\n\n${SHOP_LINE}\n\n`,
);
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const indexOf = (title: string, description: string): string =>
  `---\ntitle: ${title}\ndescription: ${description}\ntype: index\n---\n\n# ${title}\n`;

const SHOP_INDEX = indexOf('Shop', "'Carts and `orders`: open it to sell.'");

function workspace(files: Readonly<Record<string, string>>): string {
  const directory = mkdtempSync(join(tmpdir(), 'gen-agents-'));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  for (const [path, text] of Object.entries({ ...VISIONS, ...files })) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  }
  return directory;
}

function run(directory: string, ...args: string[]): { code: number | null; err: string; text: string } {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: directory, encoding: 'utf8' });
  return { code: result.status, err: result.stderr, text: readFileSync(join(directory, 'AGENTS.md'), 'utf8') };
}

describe('success cases', () => {
  it('writes the full visions one heading level deeper and the line of each domain index, keeps the rest, and --check then accepts it', () => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [SHOP]: SHOP_INDEX });
    // ACT
    const written = run(directory);
    const checked = run(directory, '--check');
    // ASSERT
    expect(written).toEqual({ code: 0, err: '', text: FILLED });
    expect(checked).toEqual({ code: 0, err: '', text: FILLED });
  });

  it('gives no line to a package without a docs index', () => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [SHOP]: SHOP_INDEX, 'packages/tool/docs/guide.md': '# Guide\n' });
    // ACT
    const written = run(directory);
    // ASSERT
    expect(written.text).toBe(FILLED);
  });
});

describe('failure cases', () => {
  it('--check fails on a vision that was edited without regenerating, names the line and changes nothing', () => {
    // ARRANGE
    const edited = VISIONS[SOFTWARE].replace('Do it.', 'Do it twice.');
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: SHOP_INDEX, [SOFTWARE]: edited });
    const message = 'visions is missing: Do it twice.';
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
    expect(actual.err).toContain(REGENERATE);
    expect(actual.text).toBe(FILLED);
  });

  it.each([
    ['one vision', { [PRODUCT]: visionOf('Product', 'PV-01 · Prove', 'PV-01 · Again') }, `${PRODUCT} and ${PRODUCT}`],
    [
      'a heading with two spaces',
      { [PRODUCT]: `${VISIONS[PRODUCT]}\n###  PV-01 · Again\n` },
      `${PRODUCT} and ${PRODUCT}`,
    ],
    ['an indented heading', { [PRODUCT]: `${VISIONS[PRODUCT]}\n ### PV-01 · Again\n` }, `${PRODUCT} and ${PRODUCT}`],
    ['two visions', { [INFORMATION]: visionOf('Information', 'PV-01 · Point') }, `${PRODUCT} and ${INFORMATION}`],
  ])('writes nothing when two tenets in %s share an ID, and names both places', (_name, visions, places) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, ...visions });
    const message = `two tenets PV-01: ${places}`;
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
    expect(actual.text).toBe(EMPTY);
  });

  it.each([
    ['an HTML comment', '<!-- visions:end -->'],
    ['a code fence', '```sh\n# install\n```'],
    ['a relative link', '[the index](INDEX.md)'],
  ])('writes nothing when a vision holds %s, and names the vision', (_name, extra) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [SOFTWARE]: `${VISIONS[SOFTWARE]}\n${extra}\n` });
    const message = `cannot copy ${SOFTWARE}`;
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
    expect(actual.text).toBe(EMPTY);
  });

  it('--check fails on a guide that reaches the size at which Antigravity cuts it off', () => {
    // ARRANGE
    const text = FILLED + 'x'.repeat(SIZE_LIMIT_BYTES - Buffer.byteLength(FILLED));
    const directory = workspace({ 'AGENTS.md': text, [SHOP]: SHOP_INDEX });
    const message = `has ${SIZE_LIMIT_BYTES} bytes`;
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
  });

  it.each([
    ['a changed description', indexOf('Shop', 'Something else.'), 'is missing: - [Shop](packages/shop/docs/index.md)'],
    ['a changed title', indexOf('Store', 'x'), 'is out of date: - [Shop](packages/shop/docs/index.md)'],
  ])('--check fails on %s, names the index and changes nothing', (_name, index, message) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: index });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
    expect(actual.err).toContain(REGENERATE);
    expect(actual.text).toBe(FILLED);
  });

  it('--check fails on a line whose index is gone', () => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': FILLED });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`is out of date: ${SHOP_LINE}`);
  });

  it.each([
    ['no description', '---\ntitle: Shop\n---\n', `${SHOP} has no "description"`],
    ['no frontmatter', '# Shop\n', `${SHOP} has no "title"`],
    ['a description of two lines', '---\ntitle: Shop\ndescription: "a\\nb"\n---\n', 'does not fit on one line'],
    ['a title that breaks the link', indexOf("'Shop]'", 'x'), 'square bracket'],
  ])('writes nothing for an index with %s', (_name, index, message) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [SHOP]: index });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(message);
    expect(actual.text).toBe(EMPTY);
  });

  it.each([
    ['no markers', '# Guide\n'],
    ['only the start marker', '<!-- visions:start -->\n'],
    ['two blocks', `${EMPTY}${EMPTY}`],
    ['the markers in the wrong order', '<!-- visions:end -->\n<!-- visions:start -->\n'],
  ])('writes nothing to a file with %s', (_name, text) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': text, [SHOP]: SHOP_INDEX });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain('<!-- visions:start -->');
    expect(actual.text).toBe(text);
  });
});

describe('edge cases', () => {
  it('--check accepts a guide one byte below the size limit', () => {
    // ARRANGE
    const text = FILLED + 'x'.repeat(SIZE_LIMIT_BYTES - 1 - Buffer.byteLength(FILLED));
    const directory = workspace({ 'AGENTS.md': text, [SHOP]: SHOP_INDEX });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual).toEqual({ code: 0, err: '', text });
  });

  it('--check fails when only the blank lines of the block were edited', () => {
    // ARRANGE
    const edited = FILLED.replace(`${SHOP_LINE}\n\n`, `${SHOP_LINE}\n`);
    const directory = workspace({ 'AGENTS.md': edited, [SHOP]: SHOP_INDEX });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain('blank lines or order');
  });
});
