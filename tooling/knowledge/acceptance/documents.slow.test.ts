import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { editText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const outputOf = ({ stdout, stderr }: { stdout: string; stderr: string }): string => stdout + stderr;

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
  it('names the glossary that a new domain lacks', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, { 'packages/zebra/package.json': '{}\n' });

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain('packages/zebra/GLOSSARY.md');
  });

  it('names a skill whose glossary no rule covers', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, { 'skills/zebra/GLOSSARY.md': '---\ntitle: Zebra\ndescription: Words of the zebra.\n---\n' });
    const listed = runScript('gen:agents', { cwd });

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(listed.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain('skills/zebra');
  });

  it('names a glossary without a type', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'packages/slots/GLOSSARY.md';
    editText(cwd, path, (text) => text.replace(/^type:.*\n/m, ''));

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain(path);
  });

  it('names a vision without the signature of a person', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const path = 'docs/vision/product.md';
    editText(cwd, path, (text) => text.replace(/^verified:\n(?: .*\n)+/m, ''));

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain(path);
    expect(outputOf(outcome)).toContain('verified');
  });

  it('fails for a dead link and for a generated list that is out of date', () => {
    // ARRANGE
    const linked = repositoryCopy();
    const listed = repositoryCopy();
    writeFiles(linked, { 'docs/zebra.md': '# Zebra\n\n[a](gone-zebra.md)\n' });
    editText(listed, 'AGENTS.md', (text) => text.replace(/^- \[.*\]\(docs\/vision\/product\.md\).*\n/m, ''));

    // ACT
    const outcomes = [linked, listed].map((cwd) => runScript('check:docs', { cwd }));

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([1, 1]);
    expect(outcomes[0]?.stderr).toContain('gone-zebra.md');
    expect(outcomes[1]?.stderr).toContain('AGENTS.md');
  });
});

describe('edge cases', () => {
  it('names a new domain whose glossary exists, but is covered by no rule', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      'packages/zebra/package.json': '{}\n',
      'packages/zebra/GLOSSARY.md': '---\ntitle: Zebra\ndescription: Words of the zebra.\n---\n',
    });
    const listed = runScript('gen:agents', { cwd });

    // ACT
    const outcome = runScript('check:docs', { cwd });

    // ASSERT
    expect(listed.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outputOf(outcome)).toContain('packages/zebra');
  });
});
