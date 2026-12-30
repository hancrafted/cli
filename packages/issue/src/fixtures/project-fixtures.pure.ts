const value = (meaning: string, next?: string) => ({
  meaning,
  example: `example of ${meaning}`,
  ...(next === undefined ? {} : { next }),
});

export const projectConfig = () => ({
  waiting: 'new',
  states: { new: { label: 'new', meaning: 'waits', transitions: [] } },
  fields: {
    priority: {
      meaning: 'how soon somebody has to act',
      choose: 'one',
      rules: ['"warm" is P1', '"late" is P2'],
      values: {
        P1: value('now', 'Call the shift lead now.'),
        P2: value('today', 'Put it on the list of today.'),
        P3: value('later'),
      },
    },
    team: {
      meaning: 'who takes it up',
      choose: 'one',
      rules: ['"oven" is bakehouse', '"crate" is vans'],
      values: { counter: value('the shop'), bakehouse: value('the ovens'), vans: value('deliveries') },
    },
  },
  parts: { all: { fields: ['priority', 'team'], step: 1 } },
  writes: { comment: false, labels: false, close: false, description: false },
  list: ['priority', 'team'],
  ticketFile: { id: 'ref', title: 'subject', body: 'text' },
});

const closing = (meaning: string) => ({ meaning, closeAs: 'completed', transitions: [] });

const open = (meaning: string) => ({ label: meaning, meaning, transitions: [] });

const GUARDS = ['solved', 'gone', 'ready', 'otherwise'] as const;

const toOutcomes = () => GUARDS.map((guard) => ({ to: guard === 'otherwise' ? 'other' : guard, by: 'human', guard }));

export function projectConfigWithEvidence() {
  const config = projectConfig();
  const type = { meaning: 'what it is', choose: 'one', values: { wish: value('a wish'), bug: value('a fault') } };
  const outcomes = { solved: closing('solved'), gone: closing('gone'), ready: open('ready'), other: open('otherwise') };
  return {
    ...config,
    states: { new: { ...config.states.new, transitions: toOutcomes() }, ...outcomes },
    fields: { ...config.fields, type },
    parts: { all: { fields: ['priority', 'team', 'type'], step: 1 } },
    decisions: ['docs/*.md'],
    prepare: ['make'],
    ticketFile: { ...config.ticketFile, labels: 'tags' },
  };
}

export const projectTicket = (ref: string, text: string, changes: object = {}) => ({
  ref,
  subject: `Report ${ref}`,
  text,
  ...changes,
});

export const projectTickets = () => [
  projectTicket('REQ-1', 'The sign is crooked.'),
  projectTicket('REQ-2', 'The crate came late.'),
  projectTicket('REQ-3', 'The oven room is warm.'),
];
