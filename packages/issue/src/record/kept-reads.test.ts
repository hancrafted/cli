import type { AbsolutePath } from '@hancrafted/kernel';
import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { keptReads } from './kept-reads.impure.ts';

const FILE = '/data/issue/octocat--tools/events/12.json' as AbsolutePath;

const EVENTS: readonly TicketEvent[] = [
  { kind: 'labeled', at: 1000, label: 'bug', actor: 'han' },
  { kind: 'closed', at: 2000, reason: 'completed', change: { name: 'pull request 7', at: 1500 } },
];

const READ = { updatedAt: '2026-12-30T10:00:00Z', events: EVENTS };

function given() {
  const ports = memoryPorts({ files: {} });
  return { ports, kept: keptReads(ports, 'octocat/tools').events };
}

const written = (item: object): string => JSON.stringify({ format: 1, ticket: '12', ...READ, ...item });

describe('success cases', () => {
  it('gives back what it kept last of a ticket', () => {
    // ARRANGE
    const { kept } = given();
    kept.save('12', { ...READ, events: [] });
    kept.save('12', READ);
    // ACT
    const actual = kept.read('12');
    // ASSERT
    expect(actual).toEqual(READ);
  });
});

const ACTS: SkillActs = {
  said: { set: ['bug'], removed: ['feature'] },
  trusted: { set: [], removed: [] },
  isUnreadable: false,
};

describe('failure cases', () => {
  it.each([
    ['no list of what was removed', { ...ACTS, said: { set: [] } }],
    ['nothing about who may write', { said: ACTS.said, isUnreadable: false }],
  ])('trusts no file of the acts of the skill with %s', (_name, acts) => {
    // ARRANGE
    const { ports } = given();
    const { skillActs } = keptReads(ports, 'octocat/tools');
    skillActs.save('12', { updatedAt: READ.updatedAt, acts: acts as SkillActs });
    // ACT
    const actual = skillActs.read('12');
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it.each([
    ['a half file', '{"format":1,"tick'],
    ['another version of the format', written({ format: 2 })],
    ['no version of the format', written({ format: undefined })],
    ['another ticket', written({ ticket: '13' })],
    ['an act that it does not know', written({ events: [{ kind: 'moved', at: 1 }] })],
    ['an act without a time', written({ events: [{ kind: 'closed' }] })],
    ['a change without a time', written({ events: [{ kind: 'closed', at: 1, change: { name: 'x' } }] })],
    ['no events', written({ events: undefined })],
    ['a key of a later version', written({ more: true })],
  ])('trusts no file with %s', (_name, text) => {
    // ARRANGE
    const { kept, ports } = given();
    kept.save('12', READ);
    ports.fs.write(FILE, text);
    // ACT
    const actual = kept.read('12');
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('goes on when it cannot write, and has kept nothing then', () => {
    // ARRANGE
    const { ports } = given();
    const write = () => {
      throw new Error('no space left');
    };
    const kept = keptReads({ ...ports, fs: { ...ports.fs, write } }, 'octocat/tools').events;
    kept.save('12', READ);
    // ACT
    const actual = kept.read('12');
    // ASSERT
    expect(actual).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('keeps the acts of the skill beside the events and not in their place', () => {
    // ARRANGE
    const { ports, kept } = given();
    const { skillActs } = keptReads(ports, 'octocat/tools');
    const item = { updatedAt: READ.updatedAt, acts: ACTS };
    kept.save('12', READ);
    skillActs.save('12', item);
    // ACT
    const actual = [kept.read('12'), skillActs.read('12')];
    // ASSERT
    expect(actual).toEqual([READ, item]);
  });

  it('trusts the file that these tests change', () => {
    // ARRANGE
    const { kept, ports } = given();
    kept.save('13', READ);
    ports.fs.write(FILE, written({}));
    // ACT
    const actual = kept.read('12');
    // ASSERT
    expect(actual).toEqual(READ);
  });
});
