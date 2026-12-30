import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentAnswer, AgentTask, Io } from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { projectConfig, projectTickets } from '../../fixtures/project-fixtures.pure.ts';
import { createIssueCommand } from '../../index.ts';
import type { ProjectWorld, SentTicket } from './project-world.types.ts';

export const PROJECT = '/shop' as AbsolutePath;

export const PROJECT_COMMIT = 'a'.repeat(40);

interface Field {
  readonly rules?: readonly string[];
  readonly values: Readonly<Record<string, unknown>>;
}

const RULE = /^"(.+)" is (\w+)$/;

const lineAfter = (message: string, start: string): string => {
  const lines = message.split('\n');
  return lines[lines.findIndex((line) => line.startsWith(start)) + 1] ?? '';
};

export const ticketIn = ({ message }: AgentTask): SentTicket =>
  JSON.parse(lineAfter(message, 'The next line is the ticket')) as SentTicket;

function chosen({ rules = [], values }: Field, body: string): string {
  const hit = rules.map((rule) => RULE.exec(rule)).find((match) => match !== null && body.includes(match[1] ?? ''));
  return hit?.[2] ?? Object.keys(values).at(-1) ?? '';
}

export function byTheRules(task: AgentTask): Partial<AgentAnswer> {
  const fields = JSON.parse(lineAfter(task.message, 'The next line is the fields')) as Record<string, Field>;
  const { title, body } = ticketIn(task);
  const answered = Object.entries(fields).map(([name, field]) => {
    const value = chosen(field, body);
    return [name, [{ value, reason: `it is ${value}`, quote: title }]];
  });
  return { output: JSON.stringify({ fields: Object.fromEntries(answered) }) };
}

const filesOf = ({ config = projectConfig(), tickets = projectTickets(), files = {} }: ProjectWorld) => ({
  [`${PROJECT}/issue-triage.config.yaml`]: stringify(config),
  [`${PROJECT}/tickets.json`]: JSON.stringify(tickets),
  ...files,
});

const BLOB = 'feedfacefeedfacefeedfacefeedfacefeedface';

function gitAnswer(
  args: readonly string[],
  { commit = PROJECT_COMMIT, tracked = [], top = PROJECT }: ProjectWorld,
): string {
  if (args.includes('--show-toplevel')) return `${top}\n`;
  if (args[0] === 'hash-object') return `${BLOB}\n`;
  if (args[0] === 'ls-tree') return tracked.map((path) => `100644 blob ${'0'.repeat(40)}\t${path}\0`).join('');
  return `${commit}\n`;
}

function answerOfGit(args: readonly string[], world: ProjectWorld) {
  const done = { code: 0, stdout: gitAnswer(args, world), stderr: '', milliseconds: 1 };
  return world.commit === '' ? { ...done, code: 128, stdout: '', stderr: 'fatal: no commit' } : done;
}

export async function inProject(world: ProjectWorld = {}) {
  const ports = memoryPorts({
    files: filesOf(world),
    symlinks: world.links ?? {},
    assets: {
      'skills/triage-ticket/references/label-ticket.md': '# Triage',
      'packages/issue/assets/prompts/triage-evidence.md': world.evidenceSkill ?? '# Evidence',
    },
    variables: world.variables ?? {},
    startedAt: Date.parse('2026-12-30T10:00:00Z'),
    respond: ({ args }) => answerOfGit(args, world),
  });
  const agentHarness = memoryAgentHarness({ traits: { efforts: ['high'] }, run: world.answer ?? byTheRules });
  const told = { out: '', err: '' };
  const io: Io = {
    out: (text) => void (told.out += text),
    err: (text) => void (told.err += text),
    readStdin: async () => '',
  };
  const checkWorkshop = memoryCheckWorkshop({ run: () => ({ exitCode: 20 }) });
  const command = createIssueCommand({ ...ports, agentHarness, checkWorkshop }, { version: '1.2.3' });
  const code = await command.run(world.argv ?? ['triage', '--all', '--tickets', 'tickets.json'], io, PROJECT);
  return { code, ...told, ports, checkWorkshop, tasks: agentHarness.tasks(), ran: ports.ran() };
}
