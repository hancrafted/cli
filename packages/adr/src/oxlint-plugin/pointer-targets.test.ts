import { describe, expect, it } from 'vitest';

import { projectLinter, messagesAt } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const RECORDS = {
  '.archgate/adrs/HCODE-004-pointer-markers.md':
    '---\nid: HCODE-004\n---\n\n## Decision\n\n### 1. Shape\n\n1. One.\n2. Two.\n\n## References\n',
  'docs/decision-records/0001-choice.md': '# Choice\n',
  'packages/verify/docs/decision-records/0002-other.md': '# Other\n',
  'docs/guide.md': '# Guide\n\n## How It Deploys\n',
  'docs/research/source.md': '# Source\n',
};
const CODE = 'export const a = 1;\n';
const GOOD = '// debt: docs/research/source.md';

const RESOLVED = [
  'decision: HCODE-004 §1',
  'decision: HCODE-004 §1.2',
  'decision: docs/decision-records/0001-choice.md',
  'decision: packages/verify/docs/decision-records/0002-other.md',
  'spec: docs/guide.md#how-it-deploys',
  'evidence: docs/research/source.md',
  'debt: docs/research/source.md',
];

const BROKEN = [
  ['a missing section', `// decision: HCODE-004 §9\n${CODE}`, 'has no Decision §9'],
  ['a missing item', `// decision: HCODE-004 §1.7\n${CODE}`, 'has no Decision §1.7'],
  ['an unknown ADR', `// decision: HXYZ-001 §1\n${CODE}`, 'no ADR HXYZ-001'],
  ['a decision outside a records folder', `// decision: docs/guide.md\n${CODE}`, 'decision-records/'],
  ['a missing heading', `// spec: docs/guide.md#nowhere\n${CODE}`, 'has no heading #nowhere'],
  ['a missing file', `// evidence: docs/research/gone.md\n${CODE}`, 'does not exist'],
  ['an external URL', `// evidence: https://example.test/page\n${CODE}`, 'external URL'],
  ['a debt URL', `// debt: https://example.test/issues/1\n${CODE}`, 'point at it with debt:'],
  ['a debt with two paths', `// debt: docs/research/source.md docs/guide.md\n${CODE}`, 'one repo-relative path'],
  ['a path that leaves the repository', `// evidence: ../outside.md\n${CODE}`, 'does not exist'],
  [
    'a path that leaves the repository and comes back',
    `// evidence: docs/../docs/research/source.md\n${CODE}`,
    'does not exist',
  ],
  ['a path from the root of the disk', `// evidence: /docs/research/source.md\n${CODE}`, 'does not exist'],
  ['a marker behind code', `export const b = 2; ${GOOD}\n${CODE}`, 'never behind code'],
  ['code behind a block marker', `/* debt: docs/research/source.md */ ${CODE}`, 'alone on its line'],
  ['a blank line under it', `${GOOD}\n\n${CODE}`, 'no blank line under it'],
] as const;

const answer = lintProject({
  rules: ['pointer-targets'],
  files: {
    ...RECORDS,
    ...Object.fromEntries(RESOLVED.map((pointer, index) => [`good-${index}.ts`, `// ${pointer}\n${CODE}`])),
    ...Object.fromEntries(BROKEN.map(([label, source]) => [`${label.replaceAll(' ', '-')}.ts`, source])),
    'stacked.ts': `${GOOD}\n// decision: HCODE-004 §1\n${CODE}`,
    'text.ts': "export const a = '// debt: docs/gone.md';\n",
  },
});

describe('success cases', () => {
  it.each(RESOLVED.map((pointer, index) => [pointer, index] as const))('passes a resolvable %s', (_pointer, index) => {
    // ARRANGE
    const path = `good-${index}.ts`;
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe('');
  });
});

describe('failure cases', () => {
  it.each(BROKEN)('fails %s', (label, _source, expected) => {
    // ARRANGE
    const path = `${label.replaceAll(' ', '-')}.ts`;
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toContain(expected);
    expect(message).toContain('(HCODE-004 [pointer-targets])');
  });
});

describe('edge cases', () => {
  it.each(['stacked.ts', 'text.ts'])('passes %s', (path) => {
    // ARRANGE
    const expected = '';
    // ACT
    const message = messagesAt(answer, path);
    // ASSERT
    expect(message).toBe(expected);
  });

  it('finds the ADRs of the repository from a folder whose own config extends the one of the root', () => {
    // ARRANGE
    const nested = {
      'app/.oxlintrc.json': '{ "extends": ["../.oxlintrc.json"] }\n',
      'app/good.ts': `// decision: HCODE-004 §1\n${CODE}`,
      'app/bad.ts': `// decision: HCODE-004 §9\n${CODE}`,
    };
    // ACT
    const fromFolder = lintProject({
      rules: ['pointer-targets'],
      isInstalled: true,
      folder: 'app',
      files: { ...RECORDS, ...nested },
    });
    // ASSERT
    expect(fromFolder.findings.map(({ path, message }) => [path, message])).toEqual([
      ['bad.ts', expect.stringContaining('HCODE-004 has no Decision §9')],
    ]);
  });
});
