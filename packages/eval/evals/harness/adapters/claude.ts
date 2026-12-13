import { createCliAgent, DENIED_GIT, READ_ONLY_GIT, type AgentOptions, type CliSpec } from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';

const DENIED_COMMANDS = [...DENIED_GIT, 'git -C', 'git --git-dir', 'git --work-tree'];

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

// tech-debt: https://github.com/hancrafted/skills/issues/193
// Claude opens its first claude_code.interaction span before its telemetry is ready, so its spans lose their parent; a 2-second SessionStart delay fixes it.
const SESSION_START_DELAY = JSON.stringify({
  hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'sleep 2' }] }] },
});

export const claudeSpec: CliSpec = {
  binaryName: 'claude',
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  // Native OpenTelemetry export, traces only; `claude_code.interaction` joins the run's trace through TRACEPARENT.
  traceEnvironment: {
    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
    OTEL_TRACES_EXPORTER: 'otlp',
    OTEL_METRICS_EXPORTER: 'none',
    OTEL_LOGS_EXPORTER: 'none',
  },
  args: ({ skill, message, sessionId, model, effort, scripts }) => [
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
    allowedTools(skill, scripts),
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
