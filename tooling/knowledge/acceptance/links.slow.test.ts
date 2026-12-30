import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { newDomain, PACKAGE_DOCUMENTS } from '../../suites/acceptance/support/places.ts';
import { editText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const GUIDE = 'docs/zebra.md';
const folder = newDomain('zebra', 'docs');
const TARGET = `${folder}/target.md`;

const names = (stderr: string, document: string, target: string): boolean =>
  stderr.split('\n').some((line) => line.split(/[\s:]+/).includes(document) && line.includes(target));

describe('success cases', () => {
  it('accepts every form of a link to a file or a heading that exists', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      [TARGET]: '# Target\n\n## `--each` and more\n\n## Limits\n\n## Limits\n\n<a id="mark"></a>\n',
      [`${folder}/two words (new).md`]: '# Two\n',
      [GUIDE]: [
        '# Here',
        `[a file](../${TARGET})`,
        `[a folder](../${folder}/)`,
        `[a file from the root](/${TARGET})`,
        `[a name with a space](<../${folder}/two words (new).md>)`,
        `[a heading with code](../${TARGET}#--each-and-more)`,
        `[the second of two equal headings](../${TARGET}#limits-1)`,
        `[an HTML anchor](../${TARGET}#mark)`,
        '[a heading of this document](#here)',
        '[a reference][target]',
        `[target]: ../${TARGET}`,
      ].join('\n\n'),
    });

    // ACT
    const outcome = runScript('check:links', { cwd });

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it('names the document and the target of every form of a dead link, in every place that holds documents', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const targets = [
      'gone-file.md',
      `../${TARGET}#gone-heading`,
      'gone-reference.md',
      'gone-html.md',
      'gone-image.png',
      `../${folder}/Target.md`,
      '../../gone-outside.md',
    ];
    const [file, heading, reference, html, image, otherCase, outside] = targets;
    writeFiles(cwd, {
      [TARGET]: '# Target\n',
      [GUIDE]: [
        '# Here',
        `[a](${file})`,
        `[a](${heading})`,
        '[a][gone]',
        `[gone]: ${reference}`,
        `<a href="${html}">a</a>`,
        `![a](${image})`,
        `[a](${otherCase})`,
        `[a](${outside})`,
      ].join('\n\n'),
    });
    const documents = ['AGENTS.md', 'README.md', 'GLOSSARY.md', ...PACKAGE_DOCUMENTS];
    for (const path of documents) editText(cwd, path, (text) => `${text}\n[a](gone-zebra.md)\n`);

    // ACT
    const outcome = runScript('check:links', { cwd });
    const unnamedTargets = targets.filter((target) => !names(outcome.stderr, GUIDE, target));
    const unnamedDocuments = documents.filter((path) => !names(outcome.stderr, path, 'gone-zebra.md'));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(unnamedTargets).toEqual([]);
    expect(unnamedDocuments).toEqual([]);
  });
});

describe('edge cases', () => {
  it('leaves out external addresses, code and comments, but fails for a pattern that finds no document', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const nowhere = 'zebra/*.md';
    writeFiles(cwd, {
      [GUIDE]: [
        '# Here',
        '[a](https://example.com/gone.md) and [b](mailto:a@example.com)',
        '`[a](gone.md)`',
        '```markdown\n[a](gone.md)\n```',
        '    [a](gone.md)',
        '<!-- [a](gone.md) -->',
      ].join('\n\n'),
    });

    // ACT
    const checked = runScript('check:links', { cwd });
    const checkedNothing = runScript('check:links', { cwd, args: [nowhere] });

    // ASSERT
    expect(checked.status).toBe(0);
    expect(checkedNothing.status).toBe(1);
    expect(checkedNothing.stderr).toContain(nowhere);
  });
});
