import { describe, expect, it } from 'vitest';

import { linesAt, projectLinter } from './lint-project.testing.ts';

const lint = projectLinter(import.meta.dirname);
const rules = ['no-comments'];
const CODE = { 'src/a.ts': '// a remark\nexport const a = 1;\n' };

describe('success cases', () => {
  it('finds a comment from the folder that adr sync writes', () => {
    // ARRANGE
    const files = { ...CODE, 'package.json': '{ "type": "module" }\n' };
    // ACT
    const answer = lint({ files, rules, isInstalled: true });
    // ASSERT
    expect(linesAt(answer, 'src/a.ts')).toEqual([1]);
  });
});

describe('failure cases', () => {
  it('finds a comment in a project whose own modules are CommonJS', () => {
    // ARRANGE
    const files = { ...CODE, 'package.json': '{ "type": "commonjs" }\n' };
    // ACT
    const answer = lint({ files, rules, isInstalled: true });
    // ASSERT
    expect(linesAt(answer, 'src/a.ts')).toEqual([1]);
  });
});

describe('edge cases', () => {
  it('finds a comment in a project without package.json', () => {
    // ARRANGE
    const files = CODE;
    // ACT
    const answer = lint({ files, rules, isInstalled: true });
    // ASSERT
    expect(linesAt(answer, 'src/a.ts')).toEqual([1]);
  });
});
