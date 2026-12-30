import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../fixtures/triage-world.types.ts';

const ME = 'maintainer';

const STRANGER = 'octocat';

const WRITE = ['triage', '12', '--write'];

const choice = (value: string) => ({ value, reason: 'r', quote: 'broken link' });

const answer = (type: string, domain: string) => ({
  fields: { type: [choice(type)], domain: [choice(domain)], concern: [] },
});

const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { answer: answer('bug', 'markdown'), ...changes },
  );

type Subject = ReturnType<typeof world>;

const setLabels = ({ github }: Subject, ...labels: string[]) => {
  const ticket = github.tickets.get(12);
  if (ticket) ticket.labels = labels;
};

const mark = (set: readonly string[], removed: readonly string[] = []): string =>
  `<!-- hancrafted skill triage-ticket ${JSON.stringify({ set, removed })} -->\nLabels`;

function comment({ github }: Subject, author: string, text: string): void {
  const ticket = github.tickets.get(12);
  if (ticket) github.say(ticket, author, text);
}

interface Summed {
  readonly decisions: readonly { readonly verdicts: Record<string, string>; readonly why: Record<string, string> }[];
}

async function decisionsOf(subject: Subject) {
  const { out } = await subject.run('summary', '--json');
  const [ticket] = (JSON.parse(out) as { readonly tickets: readonly Summed[] }).tickets;
  return ticket?.decisions ?? [];
}

const judged = async (subject: Subject) => (await decisionsOf(subject)).at(-1);

const verdictsOf = async (subject: Subject) => (await decisionsOf(subject)).map(({ verdicts }) => verdicts.labels);

const verdictOf = async (subject: Subject) => (await judged(subject))?.verdicts.labels;

const PROPOSED = ['bug', 'domain:markdown'];

const OTHER = ['feature', 'domain:markdown'];

const ON_STEP_2: WorldChanges = { labelsStep: 2 };

interface Act {
  readonly changes?: WorldChanges;
  readonly labels: readonly string[];
  readonly text: string;
  readonly author?: string;
}

async function after({ changes, labels, text, author = ME }: Act): Promise<Subject> {
  const subject = world(changes);
  await subject.run(...WRITE);
  setLabels(subject, ...labels);
  comment(subject, author, text);
  return subject;
}

const ACTS_OF_THE_SKILL: readonly [string, Act][] = [
  ['sets what triage proposed', { labels: PROPOSED, text: mark(PROPOSED) }],
  ['sets one of the proposed labels', { labels: PROPOSED, text: mark(['bug']) }],
  ['sets another label than triage proposed', { labels: OTHER, text: mark(OTHER) }],
  ['replaces a label of triage', { changes: ON_STEP_2, labels: OTHER, text: mark(['feature'], ['bug']) }],
  ['takes a label of triage away', { changes: ON_STEP_2, labels: ['domain:markdown'], text: mark([], ['bug']) }],
  ['names its labels in capitals', { labels: PROPOSED, text: mark(['BUG', 'Domain:Markdown']) }],
];

const ACTS_WITH_A_FORGED_MARK: readonly [string, Act, string][] = [
  ['takes a confirmation away', { labels: PROPOSED, text: mark(PROPOSED) }, 'unknown'],
  ['hides no label that a person chose', { labels: OTHER, text: mark(OTHER) }, 'overruled'],
  [
    'hides no label that a person took away',
    { changes: ON_STEP_2, labels: ['domain:markdown'], text: mark([], ['bug']) },
    'overruled',
  ],
  ['gives no confirmation', { labels: ['needs-triage'], text: mark(PROPOSED) }, 'open'],
];

const ACTS_OF_A_PERSON_BESIDE_THE_SKILL: readonly [string, Act, string][] = [
  ['confirms what a person chose after the skill', { labels: PROPOSED, text: mark(['feature']) }, 'confirmed'],
  [
    'overrules when a person chose another label beside that of the skill',
    { labels: ['bug', 'domain:slots', 'domain:markdown'], text: mark(['bug']) },
    'overruled',
  ],
  [
    'overrules when a person took a label of triage away and the skill another',
    { changes: ON_STEP_2, labels: [], text: mark([], ['bug']) },
    'overruled',
  ],
  [
    'overrules when a person took a proposed label away that the skill had set beside another',
    { labels: ['bug', 'domain:slots'], text: mark([...PROPOSED, 'domain:slots']) },
    'overruled',
  ],
];

describe('success cases', () => {
  it.each(ACTS_OF_THE_SKILL)('neither confirms nor overrules a decision when the skill %s', async (_name, act) => {
    // ARRANGE
    const subject = await after(act);
    // ACT
    const actual = await judged(subject);
    // ASSERT
    expect([actual?.verdicts.labels, actual?.why.labels]).toEqual([
      'unknown',
      'the skill triage-ticket set or removed a label',
    ]);
  });
});

const MARKS_THAT_NOBODY_CAN_READ: readonly [string, string][] = [
  ['without a list', '<!-- hancrafted skill triage-ticket {"set":["bug"]} -->'],
  ['in a code block', `\`\`\`text\n${mark(PROPOSED)}\n\`\`\``],
  ['that names a value and not its label', mark(['markdown'])],
];

describe('failure cases', () => {
  it.each(MARKS_THAT_NOBODY_CAN_READ)('confirms nothing by a mark %s', async (_name, text) => {
    // ARRANGE
    const subject = await after({ labels: PROPOSED, text });
    // ACT
    const actual = await verdictOf(subject);
    // ASSERT
    expect(actual).toBe('unknown');
  });

  it.each(ACTS_WITH_A_FORGED_MARK)(
    'lets a mark that a stranger forged at most take a confirmation away: it %s',
    async (_name, act, expected) => {
      // ARRANGE
      const subject = await after({ ...act, author: STRANGER });
      // ACT
      const actual = await verdictOf(subject);
      // ASSERT
      expect(actual).toBe(expected);
    },
  );
});

describe('edge cases', () => {
  const removedBug = (author: string, ...labels: string[]): Act => ({
    ...{ changes: ON_STEP_2, labels, author },
    text: mark([], ['bug']),
  });

  const REMOVED_THEN_SET_AGAIN: readonly [string, Act, string][] = [
    ['the skill had removed it', removedBug(ME, 'needs-triage', 'domain:markdown'), 'unknown'],
    ['a person had removed another label too', removedBug(ME, 'needs-triage'), 'overruled'],
    ['only a stranger says so', removedBug(STRANGER, 'needs-triage', 'domain:markdown'), 'overruled'],
  ];

  it.each(REMOVED_THEN_SET_AGAIN)(
    'judges the decision that first set a label, after triage set it again, when %s',
    async (_name, act, expected) => {
      // ARRANGE
      const subject = await after(act);
      await subject.run(...WRITE);
      // ACT
      const actual = await verdictsOf(subject);
      // ASSERT
      expect(actual).toEqual([expected, 'open']);
    },
  );

  it.each(ACTS_OF_A_PERSON_BESIDE_THE_SKILL)('%s', async (_name, act, expected) => {
    // ARRANGE
    const subject = await after(act);
    // ACT
    const actual = await verdictOf(subject);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('confirms no `none` by a type label that the skill set', async () => {
    // ARRANGE
    const subject = world({ answer: { fields: { type: [choice('bug')], domain: [choice('none')], concern: [] } } });
    await subject.run(...WRITE);
    setLabels(subject, 'bug', 'needs-refinement');
    comment(subject, ME, mark(['bug']));
    // ACT
    const actual = await verdictOf(subject);
    // ASSERT
    expect(actual).toBe('unknown');
  });

  it('takes the labels for those of a person once the comment is gone', async () => {
    // ARRANGE
    const subject = await after({ labels: PROPOSED, text: mark(PROPOSED) });
    subject.github.tickets.get(12)?.comments.pop();
    // ACT
    const actual = await verdictOf(subject);
    // ASSERT
    expect(actual).toBe('confirmed');
  });
});
