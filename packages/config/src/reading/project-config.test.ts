import type { ConfigSection, FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { layerOf } from './config-file.pure.ts';
import { OLD_FILES } from './old-files.pure.ts';
import { createConfig } from './project-config.impure.ts';
import { resolvedFrom } from './project-config.pure.ts';
import type { ConfigLayer } from './reading.types.ts';
import { readUserConfig } from './user-config.pure.ts';

const SLOTS: ConfigSection<'slots', boolean> = {
  name: 'slots',
  defaults: { enabled: true },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['enabled']);
    const enabled = shape.flag(slots.value.enabled, ['enabled']);
    return { value: enabled.value, faults: [...slots.faults, ...enabled.faults] };
  },
};

const reading = (content: FsRead, named?: string) => createConfig([SLOTS]).read(named, () => Promise.resolve(content));

const readingIn = (files: readonly string[], named?: string, oldFiles?: 'ignored') =>
  createConfig([SLOTS]).read(
    named,
    (path) => Promise.resolve(files.includes(path) ? { kind: 'text', text: '' } : { kind: 'missing' }),
    oldFiles,
  );

async function refusalOf(text: string) {
  const answer = await reading({ kind: 'text', text });
  return answer.kind === 'refused' ? answer : { faults: [], lines: [] };
}

const faultsOf = async (text: string) => (await refusalOf(text)).faults;

function textLayer(file: string, text: string): ConfigLayer {
  const layer = layerOf(file, { kind: 'text', text });
  if ('faults' in layer) throw new Error(layer.lines.join('\n'));
  return layer;
}

describe('success cases', () => {
  it('gives each section the type of its value', async () => {
    // ARRANGE
    const content: FsRead = { kind: 'text', text: 'slots: { enabled: false }\nproject: { baseBranch: main }\n' };

    // ACT
    const actual = await reading(content);
    const values: { enabled: boolean; branch: string | undefined; zero: 0 } | undefined =
      actual.kind === 'resolved'
        ? {
            enabled: actual.value.slots,
            branch: actual.value.project.baseBranch,
            zero: actual.value.exitCodes.succeeded,
          }
        : undefined;

    // ASSERT
    expect(values).toEqual({ enabled: false, branch: 'main', zero: 0 });
  });
});

describe('failure cases', () => {
  it('names the code and the whole key of each fault', async () => {
    // ARRANGE
    const texts = ['verfy: 1\n', 'slots: { enabled: 1 }\n', 'slots: [\n', '- slots\n'];
    const expected = [
      ['CONFIG_UNRECOGNISED_KEY', ['verfy']],
      ['CONFIG_INVALID_VALUE', ['slots', 'enabled']],
      ['CONFIG_NOT_YAML', []],
      ['CONFIG_NOT_YAML', []],
    ];

    // ACT
    const actual = await Promise.all(texts.map(faultsOf));

    // ASSERT
    expect(actual.map((faults) => faults.map(({ code, key }) => [code, key]))).toEqual(expected.map((each) => [each]));
  });

  it('answers every fault in the order of the checks, and shows one line for each cause in the order of the file', async () => {
    // ARRANGE
    const text = 'slots: { enabled: 1 }\nproject:\n  zones: 3\n  documentFiles: 4\nverfy: 1\n';
    const section: ConfigSection<'slots', unknown> = {
      name: 'slots',
      defaults: { enabled: true },
      check: (merged, shape) => {
        const isDefault = (merged as { enabled: unknown }).enabled === true;
        const [inner] = shape.flag(1, ['enabled']).faults;
        return { value: undefined, faults: isDefault ? [] : [inner, { ...inner, key: [], wayOut: 'is wrong' }] };
      },
    };

    // ACT
    const actual = await createConfig([section]).read(undefined, () => Promise.resolve({ kind: 'text', text }));

    // ASSERT
    expect(actual.kind === 'refused' && actual.faults.map(({ key }) => key.join('.'))).toEqual([
      'verfy',
      'project.documentFiles',
      'project.zones',
      'slots.enabled',
      'slots',
    ]);
    expect(actual.kind === 'refused' && actual.lines).toEqual([
      'hancrafted.config.yaml:1: slots is wrong',
      'hancrafted.config.yaml:3: project.zones must be a map of keys',
      'hancrafted.config.yaml:4: project.documentFiles must be a list',
      expect.stringMatching(/^hancrafted\.config\.yaml:5: verfy is no key/),
    ]);
  });

  it('refuses a section that refuses its own defaults, before it reads a file', () => {
    // ARRANGE
    const broken: ConfigSection<'slots', boolean> = { ...SLOTS, defaults: {} };
    const content: FsRead = { kind: 'missing' };
    const message = 'a section refuses its own defaults: slots.enabled must be true or false';

    // ACT
    const create = () => createConfig([broken]);
    const readOfUser = () => readUserConfig({ path: 'user.yaml', content }, broken);

    // ASSERT
    expect(create).toThrow(message);
    expect(readOfUser).toThrow(message);
  });

  it('asks to write values out when aliases repeat them too often', async () => {
    // ARRANGE
    const zones = Array.from({ length: 101 }, (_, index) => `    z${index}: *zone\n`).join('');
    const text = `project:\n  zones:\n    a: &zone { files: [a], mayImport: [] }\n${zones}`;

    // ACT
    const actual = await refusalOf(text);

    // ASSERT
    expect(actual.lines).toEqual([
      'hancrafted.config.yaml:4: the value behind an anchor is repeated too often; write some of the repeated values out',
    ]);
  });

  it('names the line of the alias that has no anchor, also behind one that has', async () => {
    // ARRANGE
    const text = 'project:\n  documentFiles: &files [a.md]\n  documentFolders: *files\nslots: *slot\n';

    // ACT
    const actual = await refusalOf(text);

    // ASSERT
    expect(actual.faults.map(({ line }) => line)).toEqual([4]);
  });

  it('names the line of a zone whose name is a number or an alias', async () => {
    // ARRANGE
    const text = [
      'hancraftedVersion: &name shop',
      'project:',
      '  zones:',
      '    1: { files: 3, mayImport: [] }',
      '    *name : { files: 3, mayImport: [] }',
      '',
    ].join('\n');

    // ACT
    const actual = await refusalOf(text);

    // ASSERT
    expect(actual.lines).toEqual([
      'hancrafted.config.yaml:4: project.zones.1.files must be a list',
      'hancrafted.config.yaml:5: project.zones.shop.files must be a list',
    ]);
  });

  it('shows the first mistake of each line of a broken file, from top to bottom', async () => {
    // ARRANGE
    const text = '%YAML 1.1\n---\nslots: !!set { a }\n<<: { a: 1 }\n? [b]\n: 1\nslots: 1\n';

    // ACT
    const actual = await refusalOf(text);

    // ASSERT
    expect(actual.lines).toEqual([
      expect.stringMatching(/^hancrafted\.config\.yaml:3: a value is no plain map/),
      expect.stringMatching(/^hancrafted\.config\.yaml:4: << is no key/),
      'hancrafted.config.yaml:5: a key must be text',
      'hancrafted.config.yaml:7: the key "slots" is there twice; remove one of the two',
    ]);
  });

  it('tells a named config that is missing from one that cannot be read', async () => {
    // ARRANGE
    const contents: FsRead[] = [{ kind: 'missing' }, { kind: 'failed', code: 'EACCES' }];
    const expected = [
      ['CONFIG_NOT_FOUND', ['rules/none.yaml:1: does not exist']],
      ['CONFIG_UNREADABLE', ['rules/none.yaml:1: cannot be read (EACCES)']],
    ];

    // ACT
    const answers = await Promise.all(contents.map((content) => reading(content, 'rules/none.yaml')));
    const actual = answers.map((answer) => (answer.kind === 'refused' ? [answer.faults[0].code, answer.lines] : []));

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('refuses a file whose whole content is the word for no value', async () => {
    // ARRANGE
    const texts = ['null\n', '~\n', '# shop\n---\nNULL\n'];

    // ACT
    const actual = await Promise.all(texts.map(refusalOf));

    // ASSERT
    expect(actual.map(({ lines }) => lines)).toEqual(
      [1, 1, 3].map((line) => [`hancrafted.config.yaml:${line}: must be a map of keys`]),
    );
  });

  it('refuses a key without a value that its section does not judge, at any depth', async () => {
    // ARRANGE
    const lax: ConfigSection<'slots', unknown> = {
      name: 'slots',
      defaults: undefined,
      check: (merged) => ({ value: merged, faults: [] }),
      mayBeEmpty: (key) => key[0] === 'free',
    };
    const text = 'slots:\n  free:\n  sizes:\n    - 1\n    - { most: }\n';

    // ACT
    const actual = await createConfig([lax]).read(undefined, () => Promise.resolve({ kind: 'text', text }));

    // ASSERT
    expect(actual.kind === 'refused' && actual.lines).toEqual([
      'hancrafted.config.yaml:5: slots.sizes[1].most is empty; give it a value, or remove the key',
    ]);
  });

  it('refuses a project that has only an old file, and names each one with the way out', async () => {
    // ARRANGE
    const wayOut = 'is not read any more; run hancrafted init and move your settings';
    const projects = [['harness.config.json'], ['markdown-harness.config.yaml'], [...OLD_FILES]];

    // ACT
    const answers = await Promise.all(projects.map((files) => readingIn(files)));

    // ASSERT
    expect(answers.map((answer) => (answer.kind === 'refused' ? answer.lines : []))).toEqual(
      projects.map((files) => files.map((file) => `${file} ${wayOut}`)),
    );
  });
});

describe('edge cases', () => {
  it('takes a file without content for a config without keys', async () => {
    // ARRANGE
    const texts = ['', '# shop\n', '---\n', '---\n# shop\n'];

    // ACT
    const actual = await Promise.all(texts.map((text) => reading({ kind: 'text', text })));

    // ASSERT
    expect(actual.map((answer) => answer.kind === 'resolved' && answer.written)).toEqual(texts.map(() => ({})));
  });

  it('reads no old file beside the new one, for a named config, and when the call ignores them', async () => {
    // ARRANGE
    const both = [...OLD_FILES, 'hancrafted.config.yaml'];

    // ACT
    const answers = await Promise.all([
      readingIn(both),
      readingIn([...OLD_FILES, 'rules.yaml'], 'rules.yaml'),
      readingIn(OLD_FILES, undefined, 'ignored'),
    ]);

    // ASSERT
    expect(answers.map((answer) => (answer.kind === 'resolved' ? answer.file : answer.lines))).toEqual([
      'hancrafted.config.yaml',
      'rules.yaml',
      undefined,
    ]);
  });

  it('names a fault by the file, the line and the place in the list where a person wrote it', () => {
    // ARRANGE
    const near = textLayer('near.yaml', 'project:\n  documentFiles: [3]\n');
    const far = textLayer('far.yaml', 'slots: 3\nproject:\n  documentFiles:\n    - b.md\n    - 7\n');
    const joined: ConfigLayer = {
      values: { slots: 3, project: { documentFiles: [3, 'b.md', 7] } },
      placeOf: (key) => {
        const [section, name, index] = key;
        if (section === 'slots') return far.placeOf(key);
        return Number(index) > 0 ? far.placeOf([section, name, Number(index) - 1]) : near.placeOf(key);
      },
    };

    // ACT
    const actual = resolvedFrom(joined, [SLOTS]);

    // ASSERT
    expect(actual).toEqual({
      faults: [
        {
          file: 'near.yaml',
          line: 2,
          key: ['project', 'documentFiles', 0],
          foundAt: ['project', 'documentFiles', 0],
          code: 'CONFIG_INVALID_VALUE',
          wayOut: 'must be text',
        },
        {
          file: 'far.yaml',
          line: 5,
          key: ['project', 'documentFiles', 1],
          foundAt: ['project', 'documentFiles', 1],
          code: 'CONFIG_INVALID_VALUE',
          wayOut: 'must be text',
        },
        {
          file: 'far.yaml',
          line: 1,
          key: ['slots'],
          foundAt: ['slots'],
          code: 'CONFIG_INVALID_VALUE',
          wayOut: 'must be a map of keys',
        },
        {
          file: 'far.yaml',
          line: 1,
          key: ['slots', 'enabled'],
          foundAt: ['slots', 'enabled'],
          code: 'CONFIG_INVALID_VALUE',
          wayOut: 'must be true or false',
        },
      ],
      lines: [
        'far.yaml:1: slots must be a map of keys',
        'far.yaml:5: project.documentFiles[1] must be text',
        'near.yaml:2: project.documentFiles[0] must be text',
      ],
    });
  });

  it('takes no value from a method that every object has', async () => {
    // ARRANGE
    const section: ConfigSection<'constructor', unknown> = {
      name: 'constructor',
      defaults: undefined,
      check: (merged) => ({ value: merged, faults: [] }),
    };

    // ACT
    const actual = await createConfig([section]).read(undefined, () => Promise.resolve({ kind: 'text', text: '{}' }));

    // ASSERT
    expect(actual.kind === 'resolved' && actual.value.constructor).toBeUndefined();
  });
  it('asks for one file, by the same path that its messages show', async () => {
    // ARRANGE
    const asked: string[] = [];
    const named = [undefined, 'rules/strict.yaml'];
    const readAt = (path: string): Promise<FsRead> => {
      asked.push(path);
      return Promise.resolve({ kind: 'text', text: 'verfy: 1\n' });
    };

    // ACT
    const answers = await Promise.all(named.map((path) => createConfig([SLOTS]).read(path, readAt)));
    const shown = answers.map((answer) => (answer.kind === 'refused' ? answer.faults[0].file : undefined));

    // ASSERT
    expect(asked).toEqual(['hancrafted.config.yaml', 'rules/strict.yaml']);
    expect(shown).toEqual(asked);
  });
});
