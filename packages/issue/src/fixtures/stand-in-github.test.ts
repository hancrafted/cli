import type { AbsolutePath, ProcessEnvironment } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { standInGithub } from './stand-in-github.impure.ts';

const NOW = Date.parse('2026-12-30T10:00:00Z');

const environment = {} as ProcessEnvironment;

const ready = { add: 'ready-for-agent', remove: 'needs-triage' };

interface Shown {
  readonly event: string;
  readonly created_at: string;
}

function subjectWith() {
  const github = standInGithub();
  github.add(12);
  github.useClock(() => NOW);
  const answerTo = (...args: string[]): unknown =>
    JSON.parse(
      github.respond({ command: 'gh', args, cwd: '/' as AbsolutePath, environment, output: 'capture' }).stdout,
    );
  const events = () =>
    (answerTo('api', 'repos/octocat/tools/issues/12/events', '--paginate', '--slurp') as Shown[][])[0];
  const view = () =>
    answerTo('issue', 'view', '12', '--repo', 'octocat/tools', '--json', 'state,stateReason,closedAt,updatedAt');
  return { github, events, view };
}

describe('success cases', () => {
  it('takes a label away before it gives another one in the same second', () => {
    // ARRANGE
    const { github, events } = subjectWith();
    // ACT
    github.relabel(12, ready);
    // ASSERT
    expect(events()?.map(({ event, created_at }) => [event, created_at])).toEqual([
      ['unlabeled', '2026-12-30T10:00:00Z'],
      ['labeled', '2026-12-30T10:00:00Z'],
    ]);
  });
});

describe('failure cases', () => {
  it('says that a ticket is open because it was reopened', () => {
    // ARRANGE
    const { github, view } = subjectWith();
    github.shut(12, 'completed');
    // ACT
    github.reopen(12);
    // ASSERT
    expect(view()).toMatchObject({ state: 'OPEN', stateReason: 'REOPENED', closedAt: null });
  });
});

describe('edge cases', () => {
  it('shows the event of a closing 2 seconds later than the closing, and no later act before it', () => {
    // ARRANGE
    const { github, events, view } = subjectWith();
    github.shut(12, 'completed');
    const closed = view();
    // ACT
    github.reopen(12);
    // ASSERT
    expect(closed).toMatchObject({ closedAt: '2026-12-30T10:00:00Z', updatedAt: '2026-12-30T10:00:00Z' });
    expect(events()?.map(({ created_at }) => created_at)).toEqual(['2026-12-30T10:00:02Z', '2026-12-30T10:00:02Z']);
  });
});
