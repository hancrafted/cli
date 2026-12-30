import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { DECISION_LINE, evidenceAnswer, GONE_SCRIPT } from '../fixtures/evidence-fixtures.pure.ts';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const WRITE = ['triage', '12', '--write'];

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: { run: () => ({ exitCode: 10 }) }, ...changes },
  );

type Subject = ReturnType<typeof world>;

const commentOf = ({ github }: Subject): string => github.tickets.get(12)?.comments[0]?.body ?? '';

const withScript = (script: string) => evidenceAnswer({ check: { script, covers: 'the dead link' } });

const evidenceOf = (subject: Subject): unknown => {
  const finding = subject.records()[0]?.finding as { readonly evidence: unknown } | undefined;
  return finding?.evidence;
};

describe('success cases', () => {
  it('shows each line of a script as it ran, with its tabs and the spaces at its end', async () => {
    // ARRANGE
    const script = 'if test -e done; then\n\texit 10 \\\n  \nfi\n\nexit 20';
    const subject = world({ answer: withScript(`${script}\n`) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    const shown = script.split('\n').map((line) => (line === '' ? '>' : `> ${line}`));
    expect(commentOf(subject)).toContain(`> \`\`\`\n${shown.join('\n')}\n> \`\`\`\n`);
    expect(actual.out).toContain(script.replaceAll(/^/gm, '    '));
  });

  it('shows the last 2,000 characters of an output', async () => {
    // ARRANGE
    const output = `${'a'.repeat(500)}${'b'.repeat(2000)}`;
    const subject = world({ evidence: { run: () => ({ exitCode: 10, output }) } });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).toContain(`> …${'b'.repeat(2000)}\n`);
  });
});

describe('failure cases', () => {
  it('publishes no name of this machine, and keeps the whole output in the record', async () => {
    // ARRANGE
    const output = 'octo-user@octo-host in /home/octo-user/tools';
    const revert = { easy: true, reason: 'only /home/octo-user/tools/a.ts changes' };
    const subject = world({ evidence: { run: () => ({ exitCode: 10, output }) }, answer: evidenceAnswer({ revert }) });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).not.toMatch(/octo-(user|host)/);
    expect(commentOf(subject)).toContain('> <user>@<host> in <home>/tools\n');
    expect(JSON.stringify(subject.records())).toContain(output);
    expect(subject.github.tickets.get(12)?.open).toBe(false);
  });

  it('publishes no name that a script coloured, joined or split, in no text of the comment', async () => {
    // ARRANGE
    const hidden = '\u001b[36mocto-user\u001b[39m x_octo-user oc\u0000to-user octo-\u200bhost ';
    const reasons = { covers: hidden, script: 'exit 10' };
    const revert = { easy: true, reason: hidden };
    const run = () => ({ exitCode: 10, output: `${hidden}${'a'.repeat(1990)}` });
    const subject = world({ evidence: { run }, answer: evidenceAnswer({ check: reasons, revert }) });
    // ACT
    await subject.run(...WRITE, '--model', hidden);
    // ASSERT
    expect(commentOf(subject)).toContain('covers: ` <user> x_<user> <user> <host> `');
    expect(commentOf(subject)).not.toMatch(/octo-|user a|-user|\[36m/);
    expect(commentOf(subject)).toMatch(/> …r> <host> a{1990}\n/);
  });

  it('does not move on a script that holds a name of this machine', async () => {
    // ARRANGE
    const subject = world({ answer: withScript('test -e /home/octo-user/done && exit 10\nexit 20') });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).not.toContain('octo-user');
    expect(commentOf(subject)).not.toContain('Triage decided to move this ticket');
    expect(actual.out).toContain(
      'a script holds a name of this machine, an address, a UUID or a colour code, which triage does not publish',
    );
    expect(subject.github.tickets.get(12)?.open).toBe(true);
  });

  it('masks a UUID and an address in each text of the comment, also in the script, and then does not move', async () => {
    // ARRANGE
    const uuid = '01234567-89AB-CDEF-0123-456789ABCDEF';
    const check = { script: `echo ${uuid} && exit 10`, covers: `the answer of 192.168.7.9 for ${uuid}` };
    const run = () => ({ exitCode: 10, output: `${uuid} by 00:1c:42:ab:cd:ef` });
    const subject = world({ evidence: { run }, answer: evidenceAnswer({ check }) });
    // ACT
    const actual = await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).not.toMatch(/01234567|192\.168|00:1c/);
    expect(commentOf(subject)).toContain('covers: ` the answer of <ip> for <uuid> `');
    expect(commentOf(subject)).toContain('> echo <uuid> && exit 10\n');
    expect(commentOf(subject)).toContain('> <uuid> by <mac>\n');
    expect(actual.out).toContain('which triage does not publish');
    expect(subject.github.tickets.get(12)?.open).toBe(true);
    expect(JSON.stringify(subject.records())).toContain(check.covers);
  });

  it('keeps each text of the agent about the ticket of a stranger in the record', async () => {
    // ARRANGE
    const texts = {
      gone: { quote: 'markdown check', script: `${GONE_SCRIPT} # PRIVATE-1` },
      wanted: { quote: DECISION_LINE, source: 'docs/links.md' },
      contradiction: { path: 'docs/links.md', quote: DECISION_LINE, reason: 'PRIVATE-2' },
    };
    const run = () => ({ exitCode: 1, output: 'PRIVATE-3' });
    const subject = world({ evidence: { run }, answer: evidenceAnswer(texts) });
    subject.github.add(12, { author: 'stranger' });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).not.toMatch(/PRIVATE|Never fetch|docs\/links|only 10 and 20|test -e/);
    expect(commentOf(subject)).toContain('the ticket names: ` markdown check `');
    expect(evidenceOf(subject)).toMatchObject(texts);
  });

  it('does not say on the ticket of a stranger why there is no check', async () => {
    // ARRANGE
    const subject = world({ answer: evidenceAnswer({ check: { none: 'PRIVATE-4' } }) });
    subject.github.add(12, { author: 'stranger' });
    // ACT
    await subject.run(...WRITE);
    // ASSERT
    expect(commentOf(subject)).toContain('> check: none\n');
    expect(commentOf(subject)).not.toContain('PRIVATE-4');
  });
});

describe('edge cases', () => {
  it.each([
    ['after', 700_000],
    ['less than a second before', 599_500],
  ])('fails a ticket whose check ends %s the end of its 10 minutes', async (_when, milliseconds) => {
    // ARRANGE
    const late: { subject?: Subject; endedAt?: number } = {};
    const run = (_script: string, turn: 1 | 2) => {
      if (turn === 1) void late.subject?.spend(milliseconds);
      return { exitCode: 10 };
    };
    late.subject = world({ evidence: { run } });
    // ACT
    const actual = await late.subject.run(...WRITE);
    // ASSERT
    expect(actual.err).toContain('the checks did not end within the 10 minutes of the ticket');
    expect(late.subject.github.writes).toEqual([]);
  });
});
