import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Outcome, writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { newDomain, PRINCIPLES_PAGE, VISION } from '../../suites/acceptance/support/places.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const GUIDE = 'AGENTS.md';
const GLOSSARY_MAP = 'GLOSSARY-MAP.md';
const ADR_INDEX = '.archgate/index.md';
const REGENERATE = 'npm run gen:agents';
const INDEX = newDomain('zebra', 'docs/index.md');
const LONGEST_VISION_CHARACTERS = 10_000;
const SIZE_LIMIT_BYTES = 24_000;

const describeAs = (text: string, description: string): string =>
  text.replace(/^description: .*$/m, `description: ${description}`);
const lineWith = (text: string, path: string): string =>
  text.split('\n').find((line) => line.startsWith('- ') && line.includes(`(${path})`)) ?? '';

interface Fault {
  readonly path: string;
  readonly edit: (text: string) => string;
}

function runWithFault(cwd: string, script: string, { path, edit }: Fault): Outcome {
  const before = existsSync(join(cwd, path)) ? readText(cwd, path) : undefined;
  writeFiles(cwd, { [path]: edit(before ?? '') });
  const outcome = runScript(script, { cwd });
  if (before === undefined) rmSync(join(cwd, path));
  else writeFileSync(join(cwd, path), before);
  return outcome;
}

describe('success cases', () => {
  it('accepts the committed lists, writes a changed description and keeps the text written by hand', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const description = 'What a zebra builds.';
    const byHand = 'A zebra wrote this by hand.';
    const committed = runScript('gen:agents:check', { cwd });
    editText(cwd, VISION, (text) => describeAs(text, description));
    editText(cwd, GUIDE, (text) => `${text}\n${byHand}\n`);

    // ACT
    const generated = runScript('gen:agents', { cwd });
    const checked = runScript('gen:agents:check', { cwd });
    const guide = readText(cwd, GUIDE);

    // ASSERT
    expect([committed.status, generated.status, checked.status]).toEqual([0, 0, 0]);
    expect(lineWith(guide, VISION)).toContain(description);
    expect(guide).toContain(byHand);
  });

  it('misses a new package document, glossary, ADR and principle in its list, and then leads to each', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const glossary = 'skills/zebra/GLOSSARY.md';
    const description = 'Opens the zebra.';
    const frontmatter = `---\ntitle: Zebra\ndescription: ${description}\n---\n`;
    const lists = [GUIDE, GLOSSARY_MAP, ADR_INDEX, PRINCIPLES_PAGE];
    writeFiles(cwd, {
      [INDEX]: frontmatter,
      [glossary]: frontmatter,
      '.archgate/adrs/ARCH-999-zebra.md': `---\nid: ARCH-999\ntitle: Zebra\ndescription: ${description}\n---\n`,
      'skills/principles/principle-zebra/SKILL.md': `---\nname: principle-zebra\ndescription: ${description}\n---\n`,
    });

    // ACT
    const checked = runScript('gen:agents:check', { cwd });
    const generated = runScript('gen:agents', { cwd });

    // ASSERT
    expect([checked.status, generated.status]).toEqual([1, 0]);
    for (const list of lists) expect(checked.stderr).toContain(list);
    expect(lineWith(readText(cwd, GUIDE), INDEX)).toContain(description);
    expect(lineWith(readText(cwd, GLOSSARY_MAP), glossary)).toContain(description);
    expect(lineWith(readText(cwd, ADR_INDEX), 'adrs/ARCH-999-zebra.md')).toContain(description);
    expect(readText(cwd, PRINCIPLES_PAGE)).toContain(`\`principle-zebra\` - ${description}`);
  });
});

describe('failure cases', () => {
  it('reports each list that is out of date, names the command that writes it and changes nothing', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const before = readText(cwd, GUIDE);
    const byHand = `- [Zebra](${VISION}) - By hand.`;
    const faults: Fault[] = [
      { path: VISION, edit: (text) => describeAs(text, 'What a zebra builds.') },
      { path: GUIDE, edit: (text) => text.replace(lineWith(text, VISION), byHand) },
      {
        path: GUIDE,
        edit: (text) => text.replace(lineWith(text, VISION), (line) => `${line}\n- [Zebra](${INDEX}) - Gone.`),
      },
    ];

    // ACT
    const outcomes = faults.map((fault) => runWithFault(cwd, 'gen:agents:check', fault));

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([1, 1, 1]);
    for (const { stderr } of outcomes) expect(stderr).toContain(GUIDE);
    for (const { stderr } of outcomes) expect(stderr).toContain(REGENERATE);
    expect(outcomes[2]?.stderr).toContain(INDEX);
    expect(readText(cwd, GUIDE)).toBe(before);
  });

  it('writes nothing while a document cannot be listed or a vision cannot reach a subagent, and names the file', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const before = readText(cwd, GUIDE);
    const changed = (text: string): string => describeAs(text, 'What a zebra builds.');
    const faults: Fault[] = [
      { path: INDEX, edit: () => '---\ntitle: Zebra\n---\n' },
      { path: VISION, edit: (text) => changed(text).padEnd(LONGEST_VISION_CHARACTERS + 1, 'z') },
      { path: VISION, edit: (text) => `${changed(text)}\n### SA-01 · Zebra\n\nDo it.\n` },
      { path: 'docs/vision/zebra.md', edit: () => '---\ntitle: Zebra\ndescription: Stripes.\n---\n\n# Zebra\n' },
    ];

    // ACT
    const outcomes = faults.map((fault) => runWithFault(cwd, 'gen:agents', fault));

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([1, 1, 1, 1]);
    expect(outcomes[0]?.stderr).toContain(INDEX);
    expect(outcomes[1]?.stderr).toContain(VISION);
    expect(outcomes[2]?.stderr).toContain(VISION);
    expect(outcomes[3]?.stderr).toContain('zebra');
    expect(readText(cwd, GUIDE)).toBe(before);
  });
});

describe('edge cases', () => {
  it('accepts a vision and a guide that just fit, and refuses a guide that an agent would read cut off', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const grow = (text: string, bytes: number): string => `${text}${'z'.repeat(bytes - Buffer.byteLength(text))}`;
    editText(cwd, VISION, (text) => text.padEnd(LONGEST_VISION_CHARACTERS, 'z'));

    // ACT
    const fits = runWithFault(cwd, 'gen:agents:check', {
      path: GUIDE,
      edit: (text) => grow(text, SIZE_LIMIT_BYTES - 1),
    });
    const cutOff = runWithFault(cwd, 'gen:agents:check', { path: GUIDE, edit: (text) => grow(text, SIZE_LIMIT_BYTES) });

    // ASSERT
    expect([fits.status, cutOff.status]).toEqual([0, 1]);
    expect(cutOff.stderr).toContain(GUIDE);
  });
});
