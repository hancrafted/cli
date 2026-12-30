import { describe, expect, it } from 'vitest';
import { repeatedKeyProblems } from './repeated-keys.pure.ts';

const LONG = 'x'.repeat(2_000);

describe('success cases', () => {
  it.each([
    ['indented by tabs', '{\n\t"a": {\n\t\t"b": [\n\t\t\t1,\n\t\t\t{ "a": 1 }\n\t\t]\n\t}\n}'],
    ['on one line without a space', '{"a":{"b":[1,{"a":"x"}]},"c":null}'],
    ['with escapes', '{"a\\/b":"\\ud83e\\udd50 \\u00e9 \\n","\\"":1}'],
    ['with words that YAML reads in its own way', '{"yes":1,"<<":{"a":1},"&a":"*a","# b":"- c","":2,"!x":3}'],
    ['with separators of lines in a text', '{"a":"\u2028\u2029\u0085","b":1}'],
    ['with long names', JSON.stringify({ [LONG]: 1, b: LONG })],
    ['with line ends of Windows', '{\r\n  "a": 1,\r\n  "b": 2\r\n}\r\n'],
    ['with the name __proto__', '{"__proto__":1,"constructor":2}'],
    ['with signs of JSON in its texts', '{"a":"{\\"a\\":1,\\"a\\":2}","b":["},{","\\\\"],"c":"\\\\"}'],
  ])('finds nothing in a JSON text %s', (_name, json) => {
    // ARRANGE
    const parsed = () => JSON.parse(json) as unknown;
    // ACT
    const problems = repeatedKeyProblems(json, 'file');
    // ASSERT
    expect(parsed).not.toThrow();
    expect(problems).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['at the top', '{"a":1,"a":1}', 'file: the key "a" is there twice'],
    ['after a text with a quote', '{"a":"\\"","a":1}', 'file: the key "a" is there twice'],
    ['after a text that ends with a backslash', '{"a":"x\\\\","b":["],"],"a":1}', 'file: the key "a" is there twice'],
    ['after a list in a list', '[[1,2],[],{"c":[3,4],"c":5}]', 'file[2]: the key "c" is there twice'],
    ['inside a list', '{"a":[0,{"b":1,"b":2}]}', 'file.a[1]: the key "b" is there twice'],
    ['with an escape', '{"é":1,"\\u00e9":2}', 'file: the key "é" is there twice'],
    ['named __proto__', '{"__proto__":1,"__proto__":2}', 'file: the key "__proto__" is there twice'],
  ])('names a key that is there twice %s, with its path', (_name, json, problem) => {
    // ARRANGE
    const expected = [problem];
    // ACT
    const problems = repeatedKeyProblems(json, 'file');
    // ASSERT
    expect(problems).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('names a key once that is there three times', () => {
    // ARRANGE
    const json = '{"a":1,"a":2,"a":3}';
    // ACT
    const problems = repeatedKeyProblems(json, 'file');
    // ASSERT
    expect(problems).toEqual(['file: the key "a" is there twice']);
  });
});
