import type { Ticket } from '../ticket/ticket.types.ts';

const value = (meaning: string) => ({ meaning, example: `example of ${meaning}` });

const states = () => ({
  'needs-triage': {
    label: 'needs-triage',
    meaning: 'waits for triage',
    transitions: [
      { to: 'ready-for-agent', by: 'human' },
      { to: 'done', by: 'triage' },
    ],
  },
  'ready-for-agent': { label: 'ready-for-agent', meaning: 'an agent can build it', transitions: [] },
  done: { meaning: 'already solved', closeAs: 'completed', transitions: [] },
});

const fields = () => ({
  type: {
    meaning: 'the kind of change',
    choose: 'one',
    values: { bug: value('a broken promise'), feature: value('new behaviour') },
  },
  domain: {
    meaning: 'where the change lands',
    choose: 'some-or-none',
    labelPrefix: 'domain:',
    values: { markdown: value('the markdown command'), slots: value('the slot pool') },
  },
  concern: {
    meaning: 'what else matters',
    choose: 'where-it-applies',
    values: { performance: value('speed'), security: value('secrets') },
  },
});

const parts = () => ({
  labels: { fields: ['type', 'domain'], step: 1 },
  concern: { fields: ['concern'], step: 1 },
  closing: { transitions: ['done'], step: 1 },
  ready: { transitions: ['ready-for-agent'], step: 1, after: ['labels'] },
});

export const configDocument = () => ({
  tracker: { kind: 'github', repository: 'octocat/tools' },
  waiting: 'needs-triage',
  states: states(),
  fields: fields(),
  parts: parts(),
  writes: { comment: true, labels: true, close: true, description: false },
});

export const waitingTicket = (changes: Partial<Ticket> = {}): Ticket => ({
  id: '12',
  title: 'The markdown check accepts a broken link',
  body: 'Run `hancrafted markdown check`:\nit passes,   although the link is dead.',
  labels: ['needs-triage'],
  open: true,
  author: 'octocat',
  updatedAt: '2026-12-01T00:00:00Z',
  comments: [{ author: 'hubot', writtenAt: '2026-12-02T00:00:00Z', text: 'It also takes 40 seconds.' }],
  ownComments: { count: 0 },
  ...changes,
});

export const goodAnswer = () => ({
  fields: {
    type: [{ value: 'bug', reason: 'the check misses a broken link', quote: 'accepts a broken link' }],
    domain: [{ value: 'markdown', reason: 'the check is there', quote: 'hancrafted markdown check' }],
    concern: [{ value: 'performance', reason: 'it is slow', quote: 'takes 40 seconds' }],
  },
});

export const ghTicket = (changes: Readonly<Record<string, unknown>> = {}) => ({
  number: 12,
  title: 'The markdown check accepts a broken link',
  body: 'Run `hancrafted markdown check`:\nit passes,   although the link is dead.',
  labels: [{ id: 'L1', name: 'needs-triage' }],
  state: 'OPEN',
  author: { login: 'octocat' },
  updatedAt: '2026-12-01T00:00:00Z',
  comments: [{ author: { login: 'hubot' }, createdAt: '2026-12-02T00:00:00Z', body: 'It also takes 40 seconds.' }],
  ...changes,
});
