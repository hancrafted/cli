import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  binaryFromEnvironment,
  createCliAgent,
  DENIED_GIT,
  READ_ONLY_GIT,
  type AgentOptions,
  type CliSpec,
} from '../cli-agent.ts';
import { launchCli } from '../launcher.ts';
import type { Agent } from '../ports.ts';
import type { ProcessResult } from '../process.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';

const DENIED_COMMANDS = [...DENIED_GIT, 'git -C', 'git --git-dir', 'git --work-tree'];

const scriptRules = (root: string, skill: string, script: string): string[] =>
  [`.claude/skills/${skill}/scripts/${script}`, `${root}/.claude/skills/${skill}/scripts/${script}`].map(
    (scriptPath) => `Bash(bash ${scriptPath}:*)`,
  );

const allowedTools = (root: string, skill: string, scripts: readonly string[]): string =>
  [
    'Read',
    'Write',
    'Edit',
    'Glob',
    'Grep',
    'Agent',
    'Task',
    'Skill',
    ...scripts.flatMap((script) => scriptRules(root, skill, script)),
    ...READ_ONLY_GIT.map((subcommand) => `Bash(git ${subcommand}:*)`),
    'Bash(ls:*)',
    'Bash(mkdir:*)',
    'Bash(date:*)',
    'Bash(test:*)',
  ].join(',');

const DISALLOWED_TOOLS = DENIED_COMMANDS.map((command) => `Bash(${command}:*)`).join(',');

// tech-debt: https://github.com/hancrafted/skills/issues/193
const SESSION_START_DELAY = JSON.stringify({
  hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'sleep 2' }] }] },
});

export const claudeSpec: CliSpec = {
  binaryName: 'claude',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  binary: (environment) => binaryFromEnvironment('claude', 'EVALS_CLAUDE_BIN', environment),
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  traceEnvironment: {
    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
    OTEL_TRACES_EXPORTER: 'otlp',
    OTEL_METRICS_EXPORTER: 'none',
    OTEL_LOGS_EXPORTER: 'none',
  },
  args: ({ skill, message, sessionId, root, model, effort, scripts }) => [
    '-p',
    message,
    '--output-format',
    'stream-json',
    '--verbose',
    '--session-id',
    sessionId,
    '--permission-mode',
    'acceptEdits',
    '--allowedTools',
    allowedTools(root, skill, scripts),
    '--disallowedTools',
    DISALLOWED_TOOLS,
    '--setting-sources',
    'project,local',
    // tech-debt: https://github.com/hancrafted/skills/issues/193
    '--settings',
    SESSION_START_DELAY,
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--effort', effort]),
  ],
  parse: parseClaudeStream,
};

export const claudeAgent = (options: AgentOptions): Agent => createCliAgent(claudeSpec, options);

const JUDGE_TIMEOUT_MILLISECONDS = 5 * 60_000;

export const claudeJudgeArgs = (prompt: string, model: string | undefined): string[] => [
  '-p',
  prompt,
  '--output-format',
  'text',
  '--tools',
  '',
  '--no-session-persistence',
  '--setting-sources',
  'project',
  ...(model === undefined ? [] : ['--model', model]),
];

export interface JudgeOptions {
  readonly binary?: string;
  readonly model?: string;
  readonly parentEnvironment: NodeJS.ProcessEnv;
  readonly timeoutMilliseconds?: number;
}

export async function runClaudeJudge(prompt: string, options: JudgeOptions): Promise<ProcessResult> {
  const folder = await mkdtemp(path.join(tmpdir(), 'evals-judge-'));
  try {
    return await launchCli({
      command: options.binary ?? claudeSpec.binaryName,
      args: claudeJudgeArgs(prompt, options.model),
      cwd: folder,
      parentEnvironment: options.parentEnvironment,
      timeoutMilliseconds: options.timeoutMilliseconds ?? JUDGE_TIMEOUT_MILLISECONDS,
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
