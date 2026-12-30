import type { ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { happenedOn, maintainerOf, ME, relabelled, secondOf, shutAs } from './stand-in-changes.impure.ts';
import type { Change, StandInState, StandInTicket } from './stand-in-github.types.ts';

const REPOSITORY = 'octocat/tools';

const TICKET_JSON = 'number title body labels state stateReason author updatedAt createdAt closedAt comments url'.split(
  ' ',
);

const UNRESOLVED = 'GraphQL: Could not resolve to an issue or pull request with the number of';

const NOT_FOUND = 'gh: Not Found (HTTP 404)';

const LIMIT_OF_GH = 30;

const ok = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 1 });

const NO_ANSWER = { code: null, stdout: '', stderr: '', timedOut: true, milliseconds: 60_000 };

const refused = (stderr: string): ProcessResult => ({ code: 1, stdout: '', stderr, milliseconds: 1 });

const ticket = (number: number, changes: Partial<StandInTicket> = {}): StandInTicket => ({
  number,
  title: 'The markdown check accepts a broken link',
  body: 'Run `hancrafted markdown check`:\nit passes, although the link is dead. It takes 40 seconds.',
  labels: ['needs-triage'],
  open: true,
  pullRequest: false,
  createdAt: `2026-11-01T00:00:${String(number).padStart(2, '0')}Z`,
  author: ME,
  comments: [],
  updatedAt: '2026-12-01T00:00:00Z',
  closedAt: null,
  stateReason: '',
  ...changes,
});

function flagsOf(words: readonly string[], allowed: readonly string[]): Record<string, string> | undefined {
  const names = words.filter((_, index) => index % 2 === 0);
  if (!names.every((name) => allowed.includes(name))) return undefined;
  const flags = Object.fromEntries(names.map((name, index) => [name, words[index * 2 + 1] ?? '']));
  return flags['--repo'] === REPOSITORY ? flags : undefined;
}

const commentJson = (number: number) => (each: StandInTicket['comments'][number]) => ({
  author: { login: each.author },
  body: each.body,
  createdAt: `2026-12-02T00:00:00.${each.id}Z`,
  url: `https://github.com/octocat/tools/issues/${number}#issuecomment-${each.id}`,
  viewerDidAuthor: each.author === ME,
});

function jsonOf(each: StandInTicket, fields: string): Record<string, unknown> | undefined {
  const all: Record<string, unknown> = {
    number: each.number,
    title: each.title,
    body: each.body,
    labels: each.labels.map((name) => ({ name })),
    state: each.open ? 'OPEN' : 'CLOSED',
    author: { login: each.author },
    stateReason: each.stateReason,
    updatedAt: each.updatedAt,
    closedAt: each.closedAt,
    createdAt: each.createdAt,
    comments: each.comments.map(commentJson(each.number)),
    url: `https://github.com/octocat/tools/${each.pullRequest ? 'pull' : 'issues'}/${each.number}`,
  };
  const wanted = fields.split(',');
  if (!wanted.every((field) => TICKET_JSON.includes(field))) return undefined;
  return Object.fromEntries(wanted.map((field) => [field, all[field]]));
}

interface Asked {
  readonly words: readonly string[];
  readonly input?: string;
}

type Verb = (state: StandInState, found: StandInTicket, asked: Asked) => ProcessResult;

const view: Verb = (_state, found, { words }) => {
  const json = jsonOf(found, flagsOf(words, ['--repo', '--json'])?.['--json'] ?? '');
  return json === undefined ? refused('Unknown JSON field') : ok(JSON.stringify(json));
};

const comment: Verb = (state, found, { words, input = '' }) => {
  const file = flagsOf(words, ['--repo', '--body-file'])?.['--body-file'];
  if (file !== '-' || input.trim() === '') return refused('GraphQL: Body cannot be blank (addComment)');
  state.writes.push(`comment ${found.number}`);
  state.say(found, ME, input);
  return ok('');
};

function changeOf(words: readonly string[]): Change | undefined {
  const flags = flagsOf(words, ['--repo', '--add-label', '--remove-label']);
  const add = flags?.['--add-label']?.split(',');
  return add === undefined ? undefined : { add, remove: flags?.['--remove-label']?.split(',') ?? [] };
}

const edit: Verb = (state, found, { words }) => {
  const change = changeOf(words);
  if (change === undefined) return refused('unknown flag');
  const unknown = [...change.add, ...change.remove].find((name) => !state.labels.includes(name));
  if (unknown !== undefined) return refused(`failed to update: '${unknown}' not found`);
  const taken = change.remove.length === 0 ? '' : ` -${change.remove.join(',')}`;
  state.writes.push(`label ${found.number} ${change.add.join(',')}${taken}`);
  relabelled(state, found, change);
  return ok('');
};

const close: Verb = (state, found, { words }) => {
  const reason = flagsOf(words, ['--repo', '--reason'])?.['--reason'];
  if (reason !== 'completed' && reason !== 'not planned') return refused('invalid argument for "-r, --reason" flag');
  if (!found.open) return ok('');
  state.writes.push(`close ${found.number} ${reason}`);
  shutAs(state, found, { reason });
  return ok('');
};

const VERBS: Readonly<Record<string, Verb>> = { view, comment, edit, close };

function list(state: StandInState, words: readonly string[]): ProcessResult {
  const flags = flagsOf(words, ['--repo', '--state', '--label', '--limit', '--json']);
  if (flags === undefined) return refused('unknown flag');
  const asked = (each: StandInTicket): boolean => each.open || flags['--state'] === 'all';
  const labelled = (each: StandInTicket): boolean =>
    flags['--label'] === undefined || each.labels.includes(flags['--label']);
  const found = [...state.tickets.values()].filter((each) => asked(each) && labelled(each));
  const limited = found.reverse().slice(0, Number(flags['--limit'] ?? LIMIT_OF_GH));
  return ok(JSON.stringify(limited.map((each) => jsonOf(each, flags['--json'] ?? ''))));
}

function issue(state: StandInState, [verb = '', ...words]: readonly string[], input?: string): ProcessResult {
  if (verb === 'list') return list(state, words);
  const [number = '', ...rest] = words;
  const found = state.tickets.get(Number(number));
  if (found === undefined) return refused(`${UNRESOLVED} ${number}.`);
  return VERBS[verb]?.(state, found, { words: rest, input }) ?? refused(`unknown command "${verb}"`);
}

const LEGACY: Readonly<Record<string, string>> = { maintain: 'write', triage: 'read' };

function permission(state: StandInState, path: string): ProcessResult {
  const login = /^repos\/octocat\/tools\/collaborators\/([^/]+)\/permission$/.exec(path)?.[1];
  const granted = state.permissions.get(login ?? '');
  return granted === undefined
    ? refused(NOT_FOUND)
    : ok(JSON.stringify({ permission: LEGACY[granted] ?? granted, role_name: granted }));
}

function patch(state: StandInState, words: readonly string[], input = '{}'): ProcessResult {
  const [flag, method, path = '', from, file] = words;
  const id = Number(/^repos\/octocat\/tools\/issues\/comments\/(\d+)$/.exec(path)?.[1]);
  const found = [...state.tickets.values()].flatMap((each) => each.comments).find((each) => each.id === id);
  const shape = `${flag} ${method} ${from} ${file}` === '--method PATCH --input -';
  if (!shape || found === undefined) return refused(NOT_FOUND);
  if (found.author !== ME) return refused('gh: Must have admin rights to Repository. (HTTP 403)');
  state.writes.push(`update comment ${id}`);
  found.body = (JSON.parse(input) as { body: string }).body;
  return ok('{}');
}

function labelList(state: StandInState, [verb, ...words]: readonly string[]): ProcessResult {
  const flags = flagsOf(words, ['--repo', '--limit', '--json']);
  if (verb !== 'list' || flags === undefined) return refused('unknown command');
  const limited = state.labels.slice(0, Number(flags['--limit'] ?? LIMIT_OF_GH));
  return ok(JSON.stringify(limited.map((name) => ({ name }))));
}

function events(state: StandInState, path: string): ProcessResult {
  const number = Number(/^repos\/octocat\/tools\/issues\/(\d+)\/events$/.exec(path)?.[1]);
  return state.tickets.has(number) ? ok(JSON.stringify([state.events.get(number) ?? []])) : refused(NOT_FOUND);
}

function api(state: StandInState, words: readonly string[], input?: string): ProcessResult {
  const [path = '', ...flags] = words;
  if (flags.join(' ') === '--paginate --slurp') return events(state, path);
  if (path === 'repos/octocat/tools/commits?per_page=1') return ok(JSON.stringify([{ sha: state.tip }]));
  return words.length === 1 ? permission(state, path) : patch(state, words, input);
}

const isAmong = (calls: ReadonlySet<string>, args: readonly string[]): boolean =>
  [...calls].some((each) => args.join(' ').startsWith(each));

function answer(state: StandInState, { command, args, input }: ProcessRequest): ProcessResult {
  const [group = '', ...words] = args;
  if (command !== 'gh') return refused(`${command}: command not found`);
  if (isAmong(state.failures, args)) return refused('HTTP 502');
  if (group === 'issue') return issue(state, words, input);
  if (group === 'api') return api(state, words, input);
  return group === 'label' ? labelList(state, words) : refused(`unknown command "${group}"`);
}

function stateOf(): StandInState {
  let lastComment = 100;
  return {
    tickets: new Map(),
    permissions: new Map([[ME, 'admin']]),
    labels: ['needs-triage', 'bug', 'feature', 'domain:markdown', 'domain:slots', 'performance', 'security'].concat([
      'needs-refinement',
      'ready-for-agent',
    ]),
    writes: [],
    failures: new Set(),
    lost: new Set(),
    stalled: new Set(),
    before: new Map(),
    events: new Map(),
    tip: 'c0ffee',
    clock: () => Date.parse('2026-12-30T10:00:00Z'),
    happened: happenedOn,
    say(on, author, body) {
      lastComment += 1;
      on.updatedAt = secondOf(this.clock());
      on.comments.push({ id: lastComment, author, body });
      return lastComment;
    },
  };
}

export function standInGithub() {
  const state = stateOf();
  const add = (number: number, changes: Partial<StandInTicket> = {}): StandInTicket => {
    const added = ticket(number, changes);
    state.tickets.set(number, added);
    return added;
  };
  const found = (number: number): StandInTicket => state.tickets.get(number) ?? add(number);
  return {
    ...state,
    say: (on: StandInTicket, author: string, body: string) => state.say(on, author, body),
    push: (commit: string) => void (state.tip = commit),
    ...maintainerOf(state, found),
    add,
    useClock: (clock: () => number) => void (state.clock = clock),
    async beforeCall(call: string): Promise<void> {
      for (const [start, act] of state.before) if (call.startsWith(start)) await act();
    },
    respond(request: ProcessRequest): ProcessResult {
      if (isAmong(state.stalled, request.args)) return NO_ANSWER;
      const answered = answer(state, request);
      return isAmong(state.lost, request.args) ? { ...answered, code: null, stdout: '', timedOut: true } : answered;
    },
  };
}
