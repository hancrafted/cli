import type { FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { ConfigFault, ConfigSection } from '../section/section.types.ts';
import { createConfig } from './project-config.impure.ts';
import type { ConfigPlace } from './reading.types.ts';

const SLOTS: ConfigSection<'slots', boolean> = {
  name: 'slots',
  defaults: { enabled: true },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['enabled']);
    const enabled = shape.flag(slots.value.enabled, ['enabled']);
    return { value: enabled.value, faults: [...slots.faults, ...enabled.faults] };
  },
};

const HERE: ConfigPlace = { folder: '.', named: undefined };

const reading = (content: FsRead, place = HERE) => createConfig([SLOTS]).read(place, () => Promise.resolve(content));

async function faultsOf(text: string): Promise<readonly ConfigFault[]> {
  const answer = await reading({ kind: 'text', text });
  return answer.kind === 'refused' ? answer.faults : [];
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

  it('tells a named config that is missing from one that cannot be read', async () => {
    // ARRANGE
    const place = { folder: '.', named: 'rules/none.yaml' };
    const contents: FsRead[] = [{ kind: 'missing' }, { kind: 'failed', code: 'EACCES' }];
    const expected = [
      ['CONFIG_NOT_FOUND', ['rules/none.yaml:1: does not exist']],
      ['CONFIG_UNREADABLE', ['rules/none.yaml:1: cannot be read (EACCES)']],
    ];

    // ACT
    const answers = await Promise.all(contents.map((content) => reading(content, place)));
    const actual = answers.map((answer) => (answer.kind === 'refused' ? [answer.faults[0].code, answer.lines] : []));

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('asks for one file, by the same path that its messages show', async () => {
    // ARRANGE
    const asked: string[] = [];
    const places = [HERE, { folder: 'other', named: undefined }, { folder: 'other', named: 'strict.yaml' }];
    const readAt = (path: string): Promise<FsRead> => {
      asked.push(path);
      return Promise.resolve({ kind: 'text', text: 'verfy: 1\n' });
    };

    // ACT
    const answers = await Promise.all(places.map((place) => createConfig([SLOTS]).read(place, readAt)));
    const shown = answers.map((answer) => (answer.kind === 'refused' ? answer.file : undefined));

    // ASSERT
    expect(asked).toEqual(['hancrafted.config.yaml', 'other/hancrafted.config.yaml', 'strict.yaml']);
    expect(shown).toEqual(asked);
  });
});
