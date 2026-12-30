import { describe, expect, it } from 'vitest';
import { type Outcome, writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { ADR, newDomain, PACKAGE_GLOSSARY, VISION } from '../../suites/acceptance/support/places.ts';
import { editText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const GLOSSARY = '---\ntitle: Zebra\ndescription: Words of the zebra.\n---\n';
const outputOf = ({ stdout, stderr }: Outcome): string => stdout + stderr;

describe('success cases', () => {
  it('accepts the documents of this repository', () => {
    // ARRANGE
    const cwd = repositoryCopy();

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('names a glossary without a type and a vision without the signature of a person', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    editText(cwd, PACKAGE_GLOSSARY, (text) => text.replace(/^type:.*\n/m, ''));
    editText(cwd, VISION, (text) => text.replace(/^verified:\n(?: .*\n)+/m, ''));

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain(PACKAGE_GLOSSARY);
    expect(outputOf(outcome)).toContain(VISION);
  });

  it.each([
    ['an ADR with a status that does not exist', ADR, (text: string) => text.replace('---\n', '---\nstatus: zebra\n')],
    ['a dead link', 'README.md', (text: string) => `${text}\n[a](gone-zebra.md)\n`],
    ['a list that is out of date', 'AGENTS.md', (text: string) => text.replace(/^- \[.*\]\(docs\/vision\/.*\n/m, '')],
  ])('fails for %s and names the file', (_label, path, edit) => {
    // ARRANGE
    const cwd = repositoryCopy();
    const [, name = path] = /([^/]+)$/.exec(path) ?? [];
    editText(cwd, path, edit);

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain(name);
  });
});

describe('edge cases', () => {
  it('names a new domain without a glossary, and a new domain or skill whose glossary no rule covers', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      [newDomain('zebra', 'package.json')]: '{}\n',
      [newDomain('yak', 'package.json')]: '{}\n',
      [newDomain('yak', 'GLOSSARY.md')]: GLOSSARY,
      'skills/zebra/GLOSSARY.md': GLOSSARY,
    });
    const listed = runScript('gen:agents', { cwd });

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(listed.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(newDomain('zebra', 'GLOSSARY.md'));
    expect(outcome.stderr).toContain(newDomain('yak', ''));
    expect(outcome.stderr).toContain('skills/zebra');
  });
});
