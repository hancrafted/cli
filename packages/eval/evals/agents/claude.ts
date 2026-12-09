import type { Agent } from '../core/types.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';
import { createCliAgent, type AgentOptions, type CliSpec } from './cli-agent.ts';
import { claudeTraceEnvironment } from './trace-environment.pure.ts';

const READ_ONLY_GIT = ['status', 'diff', 'log', 'show', 'rev-parse', 'check-ignore', 'ls-files', 'mv'];
const DENIED_COMMANDS = ['git push', 'git config', 'git remote', 'git -C', 'git --git-dir', 'git --work-tree'];

/** The shell is limited to one rule per script of the skill (a folder rule never matches), read-only git and a few file commands; no `bash -c`, no `git -C`. */
const allowedTools = (skill: string, scripts: readonly string[]): string =>
  [
    'Read',
    'Write',
    'Edit',
    'Glob',
    'Grep',
    'Agent',
    'Task',
    'Skill',
    ...scripts.map((script) => `Bash(bash .claude/skills/${skill}/scripts/${script}:*)`),
    ...READ_ONLY_GIT.map((subcommand) => `Bash(git ${subcommand}:*)`),
    'Bash(ls:*)',
    'Bash(mkdir:*)',
    'Bash(date:*)',
    'Bash(test:*)',
  ].join(',');

const DISALLOWED_TOOLS = DENIED_COMMANDS.map((command) => `Bash(${command}:*)`).join(',');

export const claudeSpec: CliSpec = {
  cli: 'claude',
  binaryName: 'claude',
  skillDir: '.claude/skills',
  args: ({ skill, message, runId, model, scripts }) => [
    '-p',
    message,
    '--output-format',
    'stream-json',
    '--verbose',
    '--session-id',
    runId,
    '--permission-mode',
    'acceptEdits',
    '--allowedTools',
    allowedTools(skill, scripts),
    '--disallowedTools',
    DISALLOWED_TOOLS,
    '--setting-sources',
    'project,local',
    ...(model === undefined ? [] : ['--model', model]),
  ],
  parse: parseClaudeStream,
  traceEnvironment: claudeTraceEnvironment,
};

export const claudeAgent = (options: AgentOptions): Agent => createCliAgent(claudeSpec, options);
