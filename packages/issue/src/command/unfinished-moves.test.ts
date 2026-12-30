import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { EvidenceWorld, WorldChanges } from '../fixtures/triage-world.types.ts';

const MINUTE = 60_000;

const NEVER = new Promise<never>(() => undefined);

const CLOSE = 'issue close 12';

const COMMENT = 'issue comment 12';

const SOLVED: EvidenceWorld = { run: () => ({ exitCode: 10 }) };

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: SOLVED, ...changes },
  );

type Subject = ReturnType<typeof world>;

interface Shown {
  readonly held: readonly string[];
  readonly tickets: readonly {
    readonly decisions: readonly { readonly verdicts: Record<string, string> }[];
    readonly unfinishedMoves: readonly { readonly state: string; readonly verdicts: Record<string, string> }[];
  }[];
}

const summaryOf = async (subject: Subject) => JSON.parse((await subject.run('summary', '--json')).out) as Shown;

async function diesAt(call: string, reaches: 'GitHub' | 'nobody'): Promise<Subject> {
  const subject = world();
  const { github } = subject;
  github.before.set(call, () => {
    if (reaches === 'GitHub') github.shut(12, 'completed');
    return NEVER;
  });
  void subject.run('triage', '12', '--write');
  await new Promise((settled) => setTimeout(settled, 20));
  github.before.clear();
  await subject.spend(MINUTE);
  return subject;
}

const triageAnother = async (subject: Subject) => {
  subject.github.add(13);
  await subject.run('triage', '13', '--write');
  return subject.github.tickets.get(13)?.open;
};

describe('success cases', () => {
  it('gives a verdict on the closing of a run that died, and names it in the summary', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'GitHub');
    subject.github.reopen(12);
    await subject.spend(MINUTE);
    subject.github.shut(12, 'completed');
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.out).toMatch(/ {2}move to done at \S+ without a decision: closing overruled\n/);
    expect(actual.out).toContain('  overruled: triage moved it to done, and it was reopened\n');
  });

  it('gives a verdict on a closing that was announced and never sent', async () => {
    // ARRANGE
    const subject = await diesAt(COMMENT, 'nobody');
    subject.github.shut(12, 'completed');
    // ACT
    const actual = await summaryOf(subject);
    // ASSERT
    expect(actual.tickets[0]?.unfinishedMoves).toMatchObject([{ state: 'done', verdicts: { closing: 'confirmed' } }]);
  });
});

describe('failure cases', () => {
  it('holds the part after a closing of a run that died was taken back and made again', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'GitHub');
    subject.github.reopen(12);
    await subject.spend(MINUTE);
    subject.github.shut(12, 'completed');
    // ACT
    const actual = await triageAnother(subject);
    // ASSERT
    expect(actual).toBe(true);
  });

  it('holds the part when GitHub does not say who made a move of unknown end', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'GitHub');
    const events = subject.github.events.get(12) ?? [];
    subject.github.events.set(
      12,
      events.map((event) => ({ ...event, actor: null })),
    );
    // ACT
    const actual = await triageAnother(subject);
    // ASSERT
    expect(actual).toBe(true);
    expect((await summaryOf(subject)).held).toEqual([
      expect.stringContaining(
        'ticket 12, which triage moved to done, saw an act of which nobody can tell whether triage made it',
      ),
    ]);
  });

  it('holds the part after a move of unknown end, also when GitHub names the login of triage', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'GitHub');
    // ACT
    const actual = await triageAnother(subject);
    // ASSERT
    expect(actual).toBe(true);
    expect((await summaryOf(subject)).tickets[0]?.unfinishedMoves).toMatchObject([
      { verdicts: { closing: 'unknown' } },
    ]);
  });

  it('sends no move when it cannot note that it begins', async () => {
    // ARRANGE
    const subject = world({
      fs: (fs) => ({
        write(path, text, mode) {
          if (text.includes('"begun"')) throw new Error('ENOSPC: no space left on device');
          fs.write(path, text, mode);
        },
      }),
    });
    // ACT
    const actual = await subject.run('triage', '12', '--write');
    // ASSERT
    expect([actual.code, subject.github.tickets.get(12)?.open]).toEqual([1, true]);
    expect(actual.err).toContain('before the move: ENOSPC');
  });
});

describe('edge cases', () => {
  it('falls back for an overruled closing that was announced and never sent', async () => {
    // ARRANGE
    const subject = await diesAt(COMMENT, 'nobody');
    subject.github.shut(12, 'completed');
    await subject.spend(MINUTE);
    subject.github.reopen(12);
    // ACT
    const actual = await triageAnother(subject);
    // ASSERT
    expect(actual).toBe(true);
  });

  it('takes a closing by somebody else within 10 minutes for the word of a human', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'nobody');
    subject.github.shut(12, 'completed', 'octocat');
    // ACT
    const actual = await summaryOf(subject);
    // ASSERT
    expect(actual.tickets[0]?.unfinishedMoves).toMatchObject([{ verdicts: { closing: 'confirmed' } }]);
  });

  it('leaves a comment that stays true when the run dies before the move', async () => {
    // ARRANGE
    const subject = await diesAt(CLOSE, 'nobody');
    // ACT
    const actual = subject.github.tickets.get(12)?.comments[0]?.body;
    // ASSERT
    expect(actual).toContain(
      '> Triage decided to move this ticket to ` done `. The state of the ticket shows whether that was done.\n',
    );
    expect(actual).toContain('> Triage decided to set ` bug `. The labels of the ticket show whether that was done.\n');
    expect(actual).not.toMatch(/Triage (moves|moved|then|set )/);
  });
});
