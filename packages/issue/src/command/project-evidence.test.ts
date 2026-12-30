import type { AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { projectConfig, projectConfigWithEvidence, projectTicket } from '../fixtures/project-fixtures.pure.ts';
import { byTheRules, PROJECT_COMMIT, inProject, PROJECT } from './testing/project-world.impure.ts';

const LIST = ['triage', '--all', '--tickets', 'tickets.json'];

const ONE = ['triage', 'REQ-1', '--tickets', 'tickets.json', '--json'];

const LABELS_ONLY =
  'issue triage: a list asks for labels only: the guards, `decisions` and `prepare` of the config do nothing here';

const READ_THE_COMMIT = ['git', 'rev-parse', '--verify', 'HEAD^{commit}'];

const CHECK = 'exit 20';

const ticketsWith = (...tags: readonly string[]) => [projectTicket('REQ-1', 'The oven room is warm.', { tags })];

const world = (...tags: readonly string[]) => ({ config: projectConfigWithEvidence(), tickets: ticketsWith(...tags) });

const withEvidence = (task: AgentTask) => {
  const labels = JSON.parse(byTheRules(task).output ?? '{}') as object;
  const wanted = { quote: 'The oven room is warm.', source: 'ticket' };
  const revert = { easy: true, reason: 'one commit' };
  return { output: JSON.stringify({ ...labels, evidence: { check: { script: CHECK, covers: 'x' }, wanted, revert } }) };
};

const programsOf = ({ ran }: Awaited<ReturnType<typeof inProject>>) =>
  ran.map(({ command, args }) => [command, ...args]);

describe('success cases', () => {
  it('lists the tickets of a project with labels only, also when a state of its config says when', async () => {
    // ARRANGE
    const place = { kind: 'isolated', repository: PROJECT, commit: PROJECT_COMMIT };
    // ACT
    const actual = await inProject({ ...world(), argv: LIST });
    // ASSERT
    const { checkWorkshop: workshop } = actual;
    expect([actual.code, workshop.preparations(), workshop.scripts()]).toEqual([0, [], []]);
    expect([actual.tasks.map((task) => task.place), programsOf(actual)]).toEqual([[place], [READ_THE_COMMIT]]);
    expect(actual.tasks[0]?.message).not.toContain('# Evidence');
  });

  it('says in one sentence that a list leaves out what the config asks for beside the labels', async () => {
    // ARRANGE
    const expected = LABELS_ONLY;
    // ACT
    const actual = await inProject({ ...world(), argv: [...LIST, '--csv'] });
    // ASSERT
    expect(actual.err.split('\n').filter((line) => line === expected)).toHaveLength(1);
  });

  it('asks for evidence and runs the check for one ticket of the file, and moves nothing', async () => {
    // ARRANGE
    const preparation = { place: { repository: PROJECT, commit: PROJECT_COMMIT }, commands: ['make'] };
    // ACT
    const actual = await inProject({ ...world(), argv: ONE, answer: withEvidence });
    // ASSERT
    const { checkWorkshop: workshop } = actual;
    const { finding, move } = JSON.parse(actual.out) as { finding: object; move?: object };
    expect([actual.code, workshop.preparations(), workshop.scripts()]).toEqual([0, [preparation], [CHECK]]);
    expect([finding, move, programsOf(actual)]).toEqual([
      expect.objectContaining({ conclusion: 'ready', state: 'ready' }),
      undefined,
      [READ_THE_COMMIT],
    ]);
  });

  it('gives the agent the rules and the labels of the file also when it asks for evidence', async () => {
    // ARRANGE
    const expected = ['# Evidence', 'A field can hold `rules`', '"rules":["\\"warm\\" is P1"', '"labels":["hot"]'];
    // ACT
    const actual = await inProject({ ...world('hot'), argv: ONE, answer: withEvidence });
    // ASSERT
    const message = actual.tasks[0]?.message ?? '';
    expect(expected.filter((text) => !message.includes(text))).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a list', LIST],
    ['one ticket with evidence', ONE],
  ])('starts no agent for %s in a repository without a commit, and says that it needs one', async (_name, argv) => {
    // ARRANGE
    const expected = 'triage needs a commit for the isolated copy, and there is none here: fatal: no commit';
    // ACT
    const actual = await inProject({ ...world(), argv, commit: '' });
    // ASSERT
    const said = `${actual.out}${actual.err}`;
    expect([actual.code, said.includes(expected), actual.tasks]).toEqual([1, true, []]);
  });

  it('does not call a ticket ready whose label in the file says security', async () => {
    // ARRANGE
    const labelled = world('security');
    // ACT
    const actual = await inProject({ ...labelled, argv: ONE, answer: withEvidence });
    // ASSERT
    expect(JSON.parse(actual.out).finding).toMatchObject({
      conclusion: 'otherwise',
      unmet: ['the ticket or the proposal says security'],
    });
  });

  it('refuses an answer of a list that holds evidence, because a list did not ask for it', async () => {
    // ARRANGE
    const expected = 'validate the proposal: answer: unknown key "evidence"';
    // ACT
    const actual = await inProject({ ...world(), argv: [...LIST, '--json'], answer: withEvidence });
    // ASSERT
    expect([actual.code, JSON.parse(actual.out).rows[0].problem]).toEqual([1, expected]);
  });
});

describe('edge cases', () => {
  it('says nothing of evidence for a config in which no state says when', async () => {
    // ARRANGE
    const config = projectConfig();
    // ACT
    const actual = await inProject({ config, argv: LIST });
    // ASSERT
    expect(actual.err).not.toContain('labels only');
  });

  it('sends a list the same message with and without the keys for evidence', async () => {
    // ARRANGE
    const { decisions: _decisions, prepare: _prepare, ...config } = projectConfigWithEvidence();
    const states = projectConfig().states;
    // ACT
    const [plain, asking] = await Promise.all([
      inProject({ config: { ...config, states }, tickets: ticketsWith(), argv: LIST }),
      inProject({ ...world(), argv: LIST }),
    ]);
    // ASSERT
    expect(asking?.tasks[0]?.message).toBe(plain?.tasks[0]?.message);
  });
});
