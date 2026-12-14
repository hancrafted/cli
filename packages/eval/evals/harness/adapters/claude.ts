import type { Lease, Ports } from '@hancrafted/kernel';
import {
  binaryFromSettings,
  createCliAgent,
  DENIED_GIT,
  READ_ONLY_GIT,
  type AgentOptions,
  type AgentPorts,
  type CliSpec,
} from '../cli-agent.ts';
import { type CliResult, launchCli } from '../launcher.ts';
import type { Agent } from '../ports.ts';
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

// debt: .audit/hancrafted-monorepo.debt.md
const SESSION_START_DELAY = JSON.stringify({
  hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'sleep 2' }] }] },
});

export const claudeSpec: CliSpec = {
  binaryName: 'claude',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  binary: (settings) => binaryFromSettings('claude', settings.claudeBinary, settings),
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
    // debt: .audit/hancrafted-monorepo.debt.md
    '--settings',
    SESSION_START_DELAY,
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--effort', effort]),
  ],
  parse: parseClaudeStream,
};

export const claudeAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(claudeSpec, ports, options);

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
  readonly timeoutMilliseconds?: number;
  readonly leaseEnvironment?: Lease['environment'];
}

export async function runClaudeJudge(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  prompt: string,
  options: JudgeOptions,
): Promise<CliResult> {
  const folder = ports.fs.makeTemporaryDirectory('evals-judge-');
  try {
    return await launchCli(ports, {
      command: options.binary ?? claudeSpec.binaryName,
      args: claudeJudgeArgs(prompt, options.model),
      cwd: folder,
      environment: options.leaseEnvironment,
      timeoutMilliseconds: options.timeoutMilliseconds ?? JUDGE_TIMEOUT_MILLISECONDS,
    });
  } finally {
    ports.fs.remove(folder);
  }
}
