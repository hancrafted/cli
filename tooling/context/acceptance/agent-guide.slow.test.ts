import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { editText, readText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const GUIDE = 'AGENTS.md';
const PRODUCT = 'docs/vision/product.md';
const REGENERATE = 'npm run gen:agents';
const describeAs = (text: string, description: string): string =>
  text.replace(/^description: .*$/m, `description: ${description}`);
const lineWith = (text: string, path: string): string =>
  text.split('\n').find((line) => line.startsWith('- ') && line.includes(`(${path})`)) ?? '';

describe('success cases', () => {
  it('accepts the lists of this repository', () => {
    // ARRANGE
    const cwd = repositoryCopy();

    // ACT
    const outcome = runScript('gen:agents:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('writes a changed description into the guide, keeps the text written by hand and is then up to date', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const description = 'What a zebra builds.';
    const byHand = 'A zebra wrote this by hand.';
    editText(cwd, PRODUCT, (text) => describeAs(text, description));
    editText(cwd, GUIDE, (text) => `${text}\n${byHand}\n`);

    // ACT
    const generated = runScript('gen:agents', { cwd });
    const checked = runScript('gen:agents:check', { cwd });
    const guide = readText(cwd, GUIDE);

    // ASSERT
    expect([generated.status, checked.status]).toEqual([0, 0]);
    expect(lineWith(guide, PRODUCT)).toContain(description);
    expect(guide).toContain(byHand);
  });

  it('leads to a new package document, a new glossary, a new ADR and a new principle', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const index = 'packages/zebra/docs/index.md';
    const glossary = 'skills/zebra/GLOSSARY.md';
    const description = 'Opens the zebra.';
    const frontmatter = `---\ntitle: Zebra\ndescription: ${description}\n---\n`;
    writeFiles(cwd, {
      [index]: frontmatter,
      [glossary]: frontmatter,
      '.archgate/adrs/ARCH-999-zebra.md': `---\nid: ARCH-999\ntitle: Zebra\ndescription: ${description}\n---\n`,
      'skills/principles/principle-zebra/SKILL.md': `---\nname: principle-zebra\ndescription: ${description}\n---\n`,
    });

    // ACT
    const outcome = runScript('gen:agents', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(lineWith(readText(cwd, GUIDE), index)).toContain(description);
    expect(lineWith(readText(cwd, 'GLOSSARY-MAP.md'), glossary)).toContain(description);
    expect(lineWith(readText(cwd, '.archgate/index.md'), 'adrs/ARCH-999-zebra.md')).toContain(description);
    expect(readText(cwd, 'docs/vision/principles.md')).toContain(`\`principle-zebra\` - ${description}`);
  });
});

describe('failure cases', () => {
  it('reports a list that is out of date, names the command that writes it and changes nothing', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const before = readText(cwd, GUIDE);
    editText(cwd, PRODUCT, (text) => describeAs(text, 'What a zebra builds.'));

    // ACT
    const outcome = runScript('gen:agents:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(GUIDE);
    expect(outcome.stderr).toContain(REGENERATE);
    expect(readText(cwd, GUIDE)).toBe(before);
  });

  it('reports a generated line that was edited by hand', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, GUIDE, (text) => text.replace(lineWith(text, PRODUCT), `- [Zebra](${PRODUCT}) - By hand.`));

    // ACT
    const outcome = runScript('gen:agents:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(GUIDE);
  });

  it.each([
    ['is too long to reach a subagent whole', PRODUCT, (text: string) => `${text}\n${'z'.repeat(10_000)}\n`],
    ['repeats the ID of another tenet', PRODUCT, (text: string) => `${text}\n### SA-01 · Zebra\n\nDo it.\n`],
  ])('writes nothing when a vision %s', (_label, path, edit) => {
    // ARRANGE
    const cwd = repositoryCopy();
    const before = readText(cwd, GUIDE);
    editText(cwd, path, (text) => edit(describeAs(text, 'What a zebra builds.')));

    // ACT
    const outcome = runScript('gen:agents', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
    expect(readText(cwd, GUIDE)).toBe(before);
  });

  it('refuses a vision that no start hook gives to a subagent', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const before = readText(cwd, GUIDE);
    writeFiles(cwd, { 'docs/vision/zebra.md': '---\ntitle: Zebra\ndescription: Stripes.\n---\n\n# Zebra\n' });

    // ACT
    const outcome = runScript('gen:agents', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain('zebra');
    expect(readText(cwd, GUIDE)).toBe(before);
  });
});

describe('edge cases', () => {
  it('reports the line of a document that is gone', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const gone = 'packages/zebra/docs/index.md';
    editText(cwd, GUIDE, (text) => {
      const line = lineWith(text, 'docs/index.md');
      return text.replace(line, `${line}\n- [Zebra](${gone}) - Gone.`);
    });

    // ACT
    const outcome = runScript('gen:agents:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(gone);
  });

  it('refuses a guide that is longer than an agent reads', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, GUIDE, (text) => `${text}\n${'z'.repeat(24_000)}\n`);

    // ACT
    const outcome = runScript('gen:agents:check', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(GUIDE);
  });
});
