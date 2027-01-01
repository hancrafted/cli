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
const HOOK_LIMIT_CHARACTERS = 10_000;

const visionOf = (title: string, ...tenets: string[]): string =>
  `---\ntype: vision\ntitle: ${title}\ndescription: What ${title} says.\n---\n\n# ${title}\n\n## Tenets\n${tenets.map((tenet) => `\n### ${tenet}\n\nDo it.\n`).join('')}`;

const VISIONS = {
  [PRODUCT]: visionOf('Product', 'PV-01 · Prove', 'PV-02 · Measure'),
  [SOFTWARE]: visionOf('Software', 'SA-01 · Split'),
  [INFORMATION]: visionOf('Information', 'IA-01 · Point'),
};
const PRINCIPLES_PAGE = 'docs/vision/principles.md';
const VISION_LINES = [
  '- [Information](docs/vision/information-architecture.md) - What Information says.',
  '- [Principles](docs/vision/principles.md) - Ten of them.',
  '- [Product](docs/vision/product.md) - What Product says.',
  '- [Software](docs/vision/software-architecture.md) - What Software says.',
].join('\n');
const PRINCIPLE = 'skills/principles/principle-ask/SKILL.md';
const PRINCIPLE_LINE = '- `principle-ask` - Use when it is unclear. Ask `first`.';
const PLAYBOOK = 'skills/playbook/playbook-sell/SKILL.md';
const PLAYBOOK_LINE = '- `playbook-sell` - Sells a cart. Use when asked.';
const SKILLS: Readonly<Record<string, string>> = {
  [PRINCIPLE]: '---\nname: principle-ask\ndescription: >-\n  Use when it is unclear.\n  Ask `first`.\n---\n',
  [PLAYBOOK]: '---\nname: playbook-sell\ndescription: Sells a cart. Use when asked.\n---\n',
};
const ROOT = 'docs/index.md';
const ROOT_LINE = '- [Root](docs/index.md) - Everything else.';
const ADR_INDEX = '.archgate/index.md';
const ADR_INDEX_LINE = '- [ADRs](.archgate/index.md) - All rules.';
const ADR = '.archgate/adrs/ARCH-001-carts.md';
const ADR_TEXT = "---\ntype: adr\nid: ARCH-001\ntitle: 'Carts'\ndescription: 'One cart: no more.'\n---\n\n# Carts\n";
const ADR_LINE = '- [ARCH-001 Carts](adrs/ARCH-001-carts.md) - One cart: no more.';
const blockOf = (name: string, text: string): string => `<!-- ${name}:start -->\n${text}<!-- ${name}:end -->\n\n`;
const guideOf = (texts: Readonly<Record<string, string>>): string =>
  `# Guide\n\nBy hand.\n\n${Object.entries(texts)
    .map(([name, text]) => blockOf(name, text))
    .join('')}More by hand.\n`;
const EMPTY = guideOf({ visions: '', domains: '', playbooks: '' });
const FILLED = guideOf({
  visions: `\n${VISION_LINES}\n\n`,
  domains: `\n${SHOP_LINE}\n${ROOT_LINE}\n${ADR_INDEX_LINE}\n\n`,
  playbooks: `\n${PLAYBOOK_LINE}\n\n`,
});
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const indexOf = (title: string, description: string): string =>
  `---\ntitle: ${title}\ndescription: ${description}\ntype: index\n---\n\n# ${title}\n`;

const SHOP_INDEX = indexOf('Shop', "'Carts and `orders`: open it to sell.'");
const adrIndexOf = (lines: string): string => `${indexOf('ADRs', 'All rules.')}\n${blockOf('adrs', lines)}By hand.\n`;
const ADR_INDEX_FILLED = adrIndexOf(`\n${ADR_LINE}\n\n`);
const pageOf = (lines: string): string =>
  `---\ntitle: Principles\ndescription: Ten of them.\n---\n\n${blockOf('principles', lines)}By hand.\n`;
const PAGE_FILLED = pageOf(`\n${PRINCIPLE_LINE}\n\n`);
const MAP = 'GLOSSARY-MAP.md';
const GLOSSARY_FILES = {
  'GLOSSARY.md': '---\ntitle: Shared\ndescription: Words of all.\n---\n',
  'packages/shop/GLOSSARY.md': '---\ntitle: Shop words\ndescription: Words of the shop.\n---\n',
  'skills/drive/GLOSSARY.md': '---\ntitle: Drive\ndescription: Words of the skill.\n---\n',
};
const mapOf = (domains: string, skills: string): string =>
  `# Map\n\n${blockOf('glossaries', domains)}By hand.\n\n${blockOf('skill-glossaries', skills)}`;
const MAP_FILLED = mapOf(
  '\n- [Shared](GLOSSARY.md) - Words of all.\n- [Shop words](packages/shop/GLOSSARY.md) - Words of the shop.\n\n',
  '\n- [Drive](skills/drive/GLOSSARY.md) - Words of the skill.\n\n',
);
const INDEXES = {
  ...GLOSSARY_FILES,
  [MAP]: MAP_FILLED,
  [ROOT]: indexOf('Root', 'Everything else.'),
  [ADR_INDEX]: ADR_INDEX_FILLED,
  [ADR]: ADR_TEXT,
  [PRINCIPLES_PAGE]: PAGE_FILLED,
};

const hookOf = (host: string, ...names: string[]): string =>
  JSON.stringify({ command: `cd "$X" && node scripts/subagent-context.ts ${host} ${names.join(' ')}` });
const VISION_NAMES = ['product', 'software-architecture', 'information-architecture', 'principles'];
const COPILOT_HOOK = '.github/hooks/subagent-context.json';
const HOOKS = {
  '.claude/settings.json': `[${VISION_NAMES.map((name) => hookOf('claude', name)).join(',')}]`,
  [COPILOT_HOOK]: hookOf('copilot', ...VISION_NAMES),
};

function workspace(files: Readonly<Record<string, string>>): string {
  const directory = mkdtempSync(join(tmpdir(), 'gen-agents-'));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  for (const [path, text] of Object.entries({ ...HOOKS, ...VISIONS, ...SKILLS, ...INDEXES, ...files })) {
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
  it('writes the line of each vision, index and playbook, keeps the rest, and --check then accepts it', () => {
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

  it.each([
    [ADR_INDEX, adrIndexOf(''), ADR_INDEX_FILLED],
    [PRINCIPLES_PAGE, pageOf(''), PAGE_FILLED],
    [MAP, mapOf('', ''), MAP_FILLED],
  ])('writes its own list into %s and keeps the rest', (page, empty, filled) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [SHOP]: SHOP_INDEX, [page]: empty });
    // ACT
    const written = run(directory);
    // ASSERT
    expect(written.code).toBe(0);
    expect(readFileSync(join(directory, page), 'utf8')).toBe(filled);
  });
});

describe('failure cases', () => {
  it('--check fails on a vision whose description changed, names the line and changes nothing', () => {
    // ARRANGE
    const edited = VISIONS[SOFTWARE].replace('What Software says.', 'Something else.');
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: SHOP_INDEX, [SOFTWARE]: edited });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`visions is missing: - [Software](${SOFTWARE}) - Something else.`);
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
    ['two visions', { [INFORMATION]: visionOf('Information', 'PV-01 · Point') }, `${INFORMATION} and ${PRODUCT}`],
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
    [
      'a vision that no hook gives to a subagent',
      { 'docs/vision/security.md': visionOf('Security', 'SE-01 · Lock') },
      '.claude/settings.json gives a subagent information-architecture, principles, product, software-architecture, and docs/vision/ holds information-architecture, principles, product, security, software-architecture',
    ],
    [
      'a hook for a file that is gone',
      { [COPILOT_HOOK]: hookOf('copilot', ...VISION_NAMES, 'gone') },
      `${COPILOT_HOOK} gives a subagent gone, `,
    ],
    [
      'a vision in a subfolder',
      { 'docs/vision/deep/extra.md': visionOf('Extra', 'EX-01 · Hide') },
      'no list would hold docs/vision/deep/extra.md',
    ],
  ])('writes nothing and --check fails on %s', (_name, files, message) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, ...files });
    // ACT
    const actual = [run(directory), run(directory, '--check')];
    // ASSERT
    expect(actual.map(({ code }) => code)).toEqual([1, 1]);
    for (const { err, text } of actual) {
      expect(err).toContain(message);
      expect(text).toBe(EMPTY);
    }
  });

  it.each([
    ['packages/cart/GLOSSARY.md', 'glossaries'],
    ['skills/refine/GLOSSARY.md', 'skill-glossaries'],
    ['skills/playbook/playbook-release/GLOSSARY.md', 'skill-glossaries'],
  ])('--check fails when the map does not list %s', (path, block) => {
    // ARRANGE
    const text = '---\ntitle: New\ndescription: New words.\n---\n';
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: SHOP_INDEX, [path]: text });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`${MAP}: ${block} is missing: - [New](${path}) - New words.`);
  });

  it('writes nothing when a vision is too long for a Claude Code subagent, and names it', () => {
    // ARRANGE
    const long = VISIONS[PRODUCT].padEnd(HOOK_LIMIT_CHARACTERS + 1, 'x');
    const directory = workspace({ 'AGENTS.md': EMPTY, [PRODUCT]: long });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`${PRODUCT} has ${HOOK_LIMIT_CHARACTERS + 1} characters, and Claude Code`);
    expect(actual.text).toBe(EMPTY);
  });

  it('writes nothing when the list of principles is too long for a Claude Code subagent', () => {
    // ARRANGE
    const skill = SKILLS[PRINCIPLE].replace('first', 'x'.repeat(HOOK_LIMIT_CHARACTERS));
    const directory = workspace({ 'AGENTS.md': EMPTY, [PRINCIPLE]: skill });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`${PRINCIPLES_PAGE} has 10`);
    expect(actual.text).toBe(EMPTY);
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

  it.each([
    ['was added', '.archgate/adrs/ARCH-002-orders.md', ADR_TEXT.replace('001', '002'), 'ARCH-002 Carts'],
    ['was renamed', ADR, ADR_TEXT.replace("title: 'Carts'", "title: 'Orders'"), 'ARCH-001 Orders'],
  ])('--check fails on an ADR that %s without regenerating, and names it', (...row) => {
    // ARRANGE
    const [, path, text, name] = row;
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: SHOP_INDEX, [path]: text });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`${ADR_INDEX}: adrs is missing: - [${name}]`);
    expect(actual.err).toContain(REGENERATE);
  });

  it.each([
    ['principle', PRINCIPLE, 'unclear', PRINCIPLE_LINE],
    ['playbook', PLAYBOOK, 'cart', PLAYBOOK_LINE],
  ])('--check fails on a %s whose description changed, names both lines and changes nothing', (...row) => {
    // ARRANGE
    const [, path, word, line] = row;
    const skill = SKILLS[path].replace(word, 'new');
    const directory = workspace({ 'AGENTS.md': FILLED, [SHOP]: SHOP_INDEX, [path]: skill });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`is missing: ${line.replace(word, 'new')}`);
    expect(actual.err).toContain(`is out of date: ${line}`);
    expect(actual.text).toBe(FILLED);
  });

  it.each([
    ['the name of another folder', SKILLS[PRINCIPLE].replace('principle-ask', 'principle-tell'), 'not its folder'],
    ['no description', '---\nname: principle-ask\n---\n', 'has no "description"'],
  ])('writes nothing for a skill with %s, and names the skill', (_name, skill, message) => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [PRINCIPLE]: skill });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain(`${PRINCIPLE} has`);
    expect(actual.err).toContain(message);
    expect(actual.text).toBe(EMPTY);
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
  it('accepts a vision with exactly as many characters as Claude Code gives a subagent, although it has more bytes', () => {
    // ARRANGE
    const directory = workspace({ 'AGENTS.md': EMPTY, [PRODUCT]: VISIONS[PRODUCT].padEnd(HOOK_LIMIT_CHARACTERS, 'é') });
    // ACT
    const actual = run(directory);
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.err).toBe('');
  });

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
    const edited = FILLED.replace(`${ADR_INDEX_LINE}\n\n`, `${ADR_INDEX_LINE}\n`);
    const directory = workspace({ 'AGENTS.md': edited, [SHOP]: SHOP_INDEX });
    // ACT
    const actual = run(directory, '--check');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.err).toContain('blank lines or order');
  });
});
