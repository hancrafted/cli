import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { editText, repositoryCopy, runScript } from '../../suites/acceptance/support/project.ts';

const GUIDE = 'docs/zebra.md';
const TARGET = 'packages/zebra/docs/target.md';

describe('success cases', () => {
  it('accepts every form of a link to a file or a heading that exists', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    writeFiles(cwd, {
      [TARGET]: '# Target\n\n## `--each` and more\n\n## Limits\n\n## Limits\n\n<a id="mark"></a>\n',
      'packages/zebra/docs/two words (new).md': '# Two\n',
      [GUIDE]: [
        '# Here',
        '[a file](../packages/zebra/docs/target.md)',
        '[a folder](../packages/zebra/docs/)',
        '[a file from the root](/packages/zebra/docs/target.md)',
        '[a name with a space](<../packages/zebra/docs/two words (new).md>)',
        '[a heading with code](../packages/zebra/docs/target.md#--each-and-more)',
        '[the second of two equal headings](../packages/zebra/docs/target.md#limits-1)',
        '[an HTML anchor](../packages/zebra/docs/target.md#mark)',
        '[a heading of this document](#here)',
        '[a reference][target]',
        '[target]: ../packages/zebra/docs/target.md',
      ].join('\n\n'),
    });

    // ACT
    const outcome = runScript('check:links', { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: '', stderr: '' });
  });
});

describe('failure cases', () => {
  it('names the document and the target of every form of a dead link', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const targets = [
      'gone-file.md',
      '../packages/zebra/docs/target.md#gone-heading',
      'gone-reference.md',
      'gone-html.md',
      'gone-image.png',
      '../packages/zebra/docs/Target.md',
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

    // ACT
    const outcome = runScript('check:links', { cwd });
    const reported = outcome.stderr.split('\n').filter((line) => line.includes(GUIDE));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(reported).toHaveLength(targets.length);
    for (const target of targets) expect(outcome.stderr).toContain(target);
  });

  it('reads the guide, the readme, the glossaries and the documents of a package', () => {
    // ARRANGE
    const cwd = repositoryCopy();
    const documents = ['AGENTS.md', 'README.md', 'GLOSSARY.md', 'packages/slots/docs/index.md'];
    for (const path of documents) editText(cwd, path, (text) => `${text}\n[a](gone-zebra.md)\n`);

    // ACT
    const outcome = runScript('check:links', { cwd });
    const reported = outcome.stderr.split('\n').filter((line) => line.includes('gone-zebra.md'));

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(reported.toSorted()).toEqual(documents.toSorted().map((path) => expect.stringContaining(path)));
  });
});

describe('edge cases', () => {
  it('leaves out external addresses, code and comments', () => {
    // ARRANGE
    const cwd = repositoryCopy();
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
    const outcome = runScript('check:links', { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: '', stderr: '' });
  });
});
