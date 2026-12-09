import path from 'node:path';
import type { Agent } from '../core/types.ts';
import { createCliAgent, type AgentOptions, type CliSpec } from './cli-agent.ts';
import { copilotTraceEnvironment } from './trace-environment.pure.ts';

const READ_ONLY_GIT = ['status', 'diff', 'log', 'show', 'rev-parse', 'check-ignore', 'ls-files', 'mv'];
const DENIED_COMMANDS = ['git push', 'git config', 'git remote'];
const WRITABLE_FOLDERS = ['.scratch', 'docs'];

/** The shell is limited to the skill's own scripts, read-only git and a few file commands. */
const scopedTools = (skill: string, scripts: readonly string[]): string[] => [
  ...scripts.map((script) => `shell(bash .github/skills/${skill}/scripts/${script}:*)`),
  ...READ_ONLY_GIT.map((subcommand) => `shell(git ${subcommand})`),
  'shell(ls:*)',
  'shell(mkdir:*)',
  'shell(date:*)',
];

export const copilotSpec: CliSpec = {
  cli: 'copilot',
  binaryName: 'copilot',
  skillDir: '.github/skills',
  args: ({ skill, message, runId, root, model, scripts }) => [
    '-p',
    message,
    '--silent',
    '--no-ask-user',
    '--trust-folder',
    '--session-id',
    runId,
    ...scopedTools(skill, scripts).map((tool) => `--allow-tool=${tool}`),
    ...WRITABLE_FOLDERS.map((folder) => `--allow-tool=write(${path.join(root, folder)}/**)`),
    ...DENIED_COMMANDS.map((command) => `--deny-tool=shell(${command})`),
    ...(model === undefined ? [] : ['--model', model]),
  ],
  parse: (stdout) => ({ output: stdout.trim(), toolCalls: [], toolCallsObserved: false }),
  traceEnvironment: copilotTraceEnvironment,
};

export const copilotAgent = (options: AgentOptions): Agent => createCliAgent(copilotSpec, options);
