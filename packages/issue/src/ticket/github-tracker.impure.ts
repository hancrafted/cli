import type { AbsolutePath, Ports, ProcessResult } from '@hancrafted/kernel';
import { isLogin, labelNamesFrom, mayWriteFrom, ownCommentsFrom, waitingFrom } from './github-answer-json.pure.ts';
import { githubProblem } from './github-answer.pure.ts';
import { TICKET_FIELDS, ticketFrom } from './ticket-json.pure.ts';
import type { Tracker } from './tracker.types.ts';
import { markedComment } from './triage-comment.pure.ts';

const LIMIT_SECONDS = 60;

const MOST_LISTED = '1000';

const NOT_FOUND = 'HTTP 404';

type GithubPorts = Pick<Ports, 'proc' | 'machine'>;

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
    if (problem !== undefined) throw new Error(problem);
    return result.stdout;
  };
  const text = async (call: Call): Promise<string> => checked(await run(call), call);
  return { run, text, json: async (call) => documentOf(await text(call)) };
}

const view = (repository: string, id: string, fields: string): Call => ({
  args: ['issue', 'view', id, '--repo', repository, '--json', fields],
  id,
});

async function permitted(gh: Gh, repository: string, author: string): Promise<boolean> {
  if (!isLogin(author)) return false;
  const result = await gh.run({ args: ['api', `repos/${repository}/collaborators/${author}/permission`] });
  if (result.code === 0) return mayWriteFrom(documentOf(result.stdout));
  if (result.stderr.includes(NOT_FOUND)) return false;
  throw new Error(`gh cannot tell whether ${author} may write: ${result.stderr.trim()}`);
}

interface NewComment {
  readonly id: string;
  readonly text: string;
}

async function writeComment(gh: Gh, repository: string, { id, text }: NewComment) {
  const own = ownCommentsFrom(await gh.json(view(repository, id, 'comments')));
  const body = markedComment(text);
  if (own.newest === undefined) {
    await gh.text({ args: ['issue', 'comment', id, '--repo', repository, '--body-file', '-'], id, input: body });
    return { action: 'created' as const, ownComments: 1 };
  }
  const target = `repos/${repository}/issues/comments/${own.newest}`;
  await gh.text({ args: ['api', '--method', 'PATCH', target, '--input', '-'], id, input: JSON.stringify({ body }) });
  return { action: 'updated' as const, ownComments: own.count };
}

export function githubTracker(ports: GithubPorts, where: Where): Tracker {
  const gh = ghOf(ports, where);
  const { repository } = where;
  return {
    read: async (id) => ticketFrom(await gh.json(view(repository, id, TICKET_FIELDS)), id),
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
    mayWrite: (author) => permitted(gh, repository, author),
    labels: async () =>
      labelNamesFrom(
        await gh.json({ args: ['label', 'list', '--repo', repository, '--limit', MOST_LISTED, '--json', 'name'] }),
      ),
    comment: (id, text) => writeComment(gh, repository, { id, text }),
    async addLabels(id, labels) {
      await gh.text({ args: ['issue', 'edit', id, '--repo', repository, '--add-label', labels.join(',')], id });
    },
  };
}
