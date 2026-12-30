import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { decisionStore } from './decision-store.impure.ts';

const FOLDER = '/data/issue/octocat--tools/intents' as AbsolutePath;

const intent = (id: string, time = '2026-12-30T10:00:00.000Z') => ({ id, time, ticket: '12', labels: ['bug'] });

const storeOn = (ports: ReturnType<typeof memoryPorts>) => decisionStore(ports, 'octocat/tools');

describe('success cases', () => {
  it('reads back what it saved, oldest first', () => {
    // ARRANGE
    const store = storeOn(memoryPorts());
    const [early, late] = [intent('b', '2026-12-30T09:00:00+01:00'), intent('a', '2026-12-30T08:30:00Z')];
    // ACT
    store.intend(late);
    store.intend(early);
    // ASSERT
    expect(store.read()).toEqual({ decisions: [], intents: [early, late], unreadable: [] });
  });

  it('keeps two intents of the same moment and ticket', () => {
    // ARRANGE
    const store = storeOn(memoryPorts());
    // ACT
    for (const id of ['a', 'b']) store.intend(intent(id));
    // ASSERT
    expect(store.read().intents).toHaveLength(2);
  });
});

describe('failure cases', () => {
  it('leaves nothing that reads as a record when it is cut before the file has its name', () => {
    // ARRANGE
    const ports = memoryPorts();
    const cut = () => {
      throw new Error('cut');
    };
    const store = storeOn({ ...ports, fs: { ...ports.fs, rename: cut } });
    // ACT
    const saving = () => store.intend(intent('a'));
    // ASSERT
    expect(saving).toThrow('cut');
    expect(store.read()).toEqual({ decisions: [], intents: [], unreadable: [] });
  });

  it('names a folder that is there and cannot be listed', () => {
    // ARRANGE
    const store = storeOn(memoryPorts({ files: { [FOLDER]: 'a file' } }));
    // ACT
    const { unreadable } = store.read();
    // ASSERT
    expect(unreadable).toEqual([{ file: FOLDER, problem: 'cannot be listed' }]);
  });
});

describe('edge cases', () => {
  it('reads both notes of one run, and refuses a note of a move that does not name its version', () => {
    // ARRANGE
    const store = storeOn(memoryPorts());
    const target = { to: 'done', guard: 'solved', at: '2026-12-30T10:00:00Z' } as const;
    const move = { ...target, version: { agent: 'copilot', model: null, effort: null, skillHash: 'skill' } };
    // ACT
    store.intend({ ...intent('a'), move });
    store.intend({ ...intent('a'), move: { ...move, begun: true } });
    store.intend({ ...intent('b'), move: { ...target } as typeof move });
    // ASSERT
    const { intents, unreadable } = store.read();
    expect(new Set(intents.map(({ move: noted }) => noted?.begun))).toEqual(new Set([undefined, true]));
    expect(unreadable).toMatchObject([{ problem: expect.stringContaining('move.version') }]);
  });

  it('reads nothing from a folder that does not exist yet', () => {
    // ARRANGE
    const store = storeOn(memoryPorts());
    // ACT
    const actual = store.read();
    // ASSERT
    expect(actual).toEqual({ decisions: [], intents: [], unreadable: [] });
  });
});
