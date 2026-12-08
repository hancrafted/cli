import type { Agent } from '../core/types.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';
import { createCliAgent, type AgentOptions, type CliSpec } from './cli-agent.ts';
import { claudeTraceArgs } from './tracing.ts';

const ALLOWED_TOOLS = [
  'Read',
  'Write',
  'Edit',
  'Glob',
  'Grep',
  'Agent',
  'Task',
  'Skill',
  'Bash(bash:*)',
  'Bash(git:*)',
  'Bash(ls:*)',
  'Bash(cat:*)',
  'Bash(mkdir:*)',
  'Bash(date:*)',
  'Bash(test:*)',
].join(',');

export const claudeSpec: CliSpec = {
  cli: 'claude',
  binaryName: 'claude',
  skillDir: '.claude/skills',
  args: ({ message, runId, model }) => [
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
    ALLOWED_TOOLS,
    '--setting-sources',
    'project,local',
    ...(model === undefined ? [] : ['--model', model]),
  ],
  parse: parseClaudeStream,
  traceArgs: claudeTraceArgs,
};

export const claudeAgent = (options: AgentOptions): Agent => createCliAgent(claudeSpec, options);
