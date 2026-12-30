import type { AbsolutePath, Ports, ProcessResult } from '@hancrafted/kernel';
import { githubProblem } from './github-answer.pure.ts';
import { TICKET_FIELDS, ticketFrom } from './ticket-json.pure.ts';
import type { TicketSource } from './ticket.types.ts';

const LIMIT_SECONDS = 60;

type GithubPorts = Pick<Ports, 'proc' | 'machine'>;

interface Tracker {
  readonly repository: string;
  readonly cwd: AbsolutePath;
}

async function view({ proc, machine }: GithubPorts, { repository, cwd }: Tracker, id: string): Promise<ProcessResult> {
  try {
    return await proc.run({
      command: 'gh',
      args: ['issue', 'view', id, '--repo', repository, '--json', TICKET_FIELDS],
      cwd,
      environment: machine.baseEnvironment({ GH_PROMPT_DISABLED: '1' }, (name) => name.startsWith('GIT_')),
      output: 'capture',
      timeoutMilliseconds: LIMIT_SECONDS * 1000,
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

export function githubTicketSource(ports: GithubPorts, tracker: Tracker): TicketSource {
  return {
    async read(id) {
      const result = await view(ports, tracker, id);
      const problem = githubProblem(result, { id, repository: tracker.repository, limitSeconds: LIMIT_SECONDS });
      if (problem !== undefined) throw new Error(problem);
      return ticketFrom(documentOf(result.stdout), id);
    },
  };
}
