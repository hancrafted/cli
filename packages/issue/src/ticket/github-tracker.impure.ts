import type { AbsolutePath, Ports, ProcessResult } from '@hancrafted/kernel';
import { CLOSINGS_QUERY, withChanges } from './closed-by-change.pure.ts';
import { eventsFrom, isLogin, labelNamesFrom, mayWriteFrom, tipFrom, waitingFrom } from './github-answer-json.pure.ts';
import { githubProblem, isClearRefusal, noAnswer } from './github-answer.pure.ts';
import { STATE_FIELDS, statesFrom, TICKET_FIELDS, ticketFrom } from './ticket-json.pure.ts';
import type { OwnComments } from './ticket.types.ts';
import { RefusedByTrackerError } from './tracker-error.pure.ts';
import type { TicketEvent, Tracker } from './tracker.types.ts';
import { markedComment } from './triage-comment.pure.ts';

const LIMIT_SECONDS = 60;

const MOST_LISTED = '1000';

const MOST_STATES = '3000';

const ALL_STATES = ['--state', 'all', '--limit', MOST_STATES, '--json', STATE_FIELDS];

const NOT_FOUND = 'HTTP 404';

type GithubPorts = Pick<Ports, 'machine'> & { readonly proc: Pick<Ports['proc'], 'run'> };

interface Where {
  readonly repository: string;
  readonly cwd: AbsolutePath;
}

interface Call {
  readonly args: readonly string[];
  readonly id?: string;
  readonly input?: string;
}

interface Gh {
  run(call: Call): Promise<ProcessResult>;
  text(call: Call): Promise<string>;
  json(call: Call): Promise<unknown>;
}

async function ran({ proc, machine }: GithubPorts, { cwd }: Where, { args, input }: Call): Promise<ProcessResult> {
  try {
    return await proc.run({
      command: 'gh',
      args,
      cwd,
      environment: machine.baseEnvironment({ GH_PROMPT_DISABLED: '1' }, (name) => name.startsWith('GIT_')),
      output: 'capture',
      timeoutMilliseconds: LIMIT_SECONDS * 1000,
      ...(input === undefined ? {} : { input }),
    });
  } catch (error) {
    const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
    if (missing) throw new Error('gh is not installed or not on PATH', { cause: error });
    throw error;
  }
}

function documentOf(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch (error) {
    throw new Error('gh did not answer with JSON', { cause: error });
  }
}

function ghOf(ports: GithubPorts, where: Where): Gh {
  const run = (call: Call): Promise<ProcessResult> => ran(ports, where, call);
  const checked = (result: ProcessResult, { id = '' }: Call): string => {
    const problem = githubProblem(result, { id, repository: where.repository, limitSeconds: LIMIT_SECONDS });
    if (problem === undefined) return result.stdout;
    throw isClearRefusal(result) ? new RefusedByTrackerError(problem) : new Error(problem);
  };
  const text = async (call: Call): Promise<string> => checked(await run(call), call);
  return { run, text, json: async (call) => documentOf(await text(call)) };
}

async function permitted(gh: Gh, repository: string, author: string): Promise<boolean> {
  if (!isLogin(author)) return false;
  const result = await gh.run({ args: ['api', `repos/${repository}/collaborators/${author}/permission`] });
  if (result.code === 0) return mayWriteFrom(documentOf(result.stdout));
  if (result.stderr.includes(NOT_FOUND)) return false;
  throw new Error(
    `gh cannot tell whether ${author} may write: ${noAnswer(result, LIMIT_SECONDS) ?? result.stderr.trim()}`,
  );
}

function askingOnce(ask: (author: string) => Promise<boolean>): (author: string) => Promise<boolean> {
  const answers = new Map<string, boolean>();
  return async (author) => {
    const answer = answers.get(author) ?? (await ask(author));
    answers.set(author, answer);
    return answer;
  };
}

interface NewComment {
  readonly id: string;
  readonly text: string;
  readonly own: OwnComments;
}

async function writeComment(gh: Gh, repository: string, { id, text, own }: NewComment) {
  const body = markedComment(text);
  if (own.newest === undefined) {
    await gh.text({ args: ['issue', 'comment', id, '--repo', repository, '--body-file', '-'], id, input: body });
    return { action: 'created' as const, ownComments: 1 };
  }
  const target = `repos/${repository}/issues/comments/${own.newest}`;
  await gh.text({ args: ['api', '--method', 'PATCH', target, '--input', '-'], id, input: JSON.stringify({ body }) });
  return { action: 'updated' as const, ownComments: own.count };
}

const eventsOf = async (gh: Gh, repository: string, id: string): Promise<readonly TicketEvent[]> =>
  eventsFrom(await gh.json({ args: ['api', `repos/${repository}/issues/${id}/events`, '--paginate', '--slurp'], id }));

async function eventsWithChanges(gh: Gh, repository: string, id: string): Promise<readonly TicketEvent[]> {
  const events = await eventsOf(gh, repository, id);
  if (!events.some(({ kind }) => kind === 'closed')) return events;
  const [owner, name] = repository.split('/');
  const which = ['-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${id}`];
  return withChanges(
    events,
    await gh.json({ args: ['api', 'graphql', ...which, '-f', `query=${CLOSINGS_QUERY}`], id }),
  );
}

type StateCalls = Pick<Tracker, 'events' | 'eventsWithChanges' | 'states' | 'tip' | 'moveLabel' | 'close'>;

function stateCalls(gh: Gh, repository: string): StateCalls {
  return {
    events: (id) => eventsOf(gh, repository, id),
    eventsWithChanges: (id) => eventsWithChanges(gh, repository, id),
    states: async () => statesFrom(await gh.json({ args: ['issue', 'list', '--repo', repository, ...ALL_STATES] })),
    tip: async () => tipFrom(await gh.json({ args: ['api', `repos/${repository}/commits?per_page=1`] })),
    async moveLabel(id, { add, remove }) {
      const labels = ['--add-label', add, '--remove-label', remove];
      await gh.text({ args: ['issue', 'edit', id, '--repo', repository, ...labels], id });
    },
    async close(id, reason) {
      await gh.text({ args: ['issue', 'close', id, '--repo', repository, '--reason', reason], id });
    },
  };
}

export function githubTracker(ports: GithubPorts, where: Where): Tracker {
  const gh = ghOf(ports, where);
  const { repository } = where;
  return {
    repository,
    read: async (id) =>
      ticketFrom(await gh.json({ args: ['issue', 'view', id, '--repo', repository, '--json', TICKET_FIELDS], id }), id),
    waiting: async (label) =>
      waitingFrom(
        await gh.json({
          args: ['issue', 'list', '--repo', repository, '--state', 'open', '--label', label].concat([
            '--limit',
            MOST_LISTED,
            '--json',
            'number,createdAt',
          ]),
        }),
      ),
    mayWrite: askingOnce((author) => permitted(gh, repository, author)),
    labels: async () =>
      labelNamesFrom(
        await gh.json({ args: ['label', 'list', '--repo', repository, '--limit', MOST_LISTED, '--json', 'name'] }),
      ),
    comment: (id, text, own) => writeComment(gh, repository, { id, text, own }),
    async addLabels(id, labels) {
      await gh.text({ args: ['issue', 'edit', id, '--repo', repository, '--add-label', labels.join(',')], id });
    },
    ...stateCalls(gh, repository),
  };
}
