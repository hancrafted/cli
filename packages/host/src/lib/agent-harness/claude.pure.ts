import { AGENT_ACCESS } from '../isolation/agent-access.pure.ts';
import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { claudeModelAnswered, parseClaudeStream } from './claude-stream.pure.ts';
import { DENIED_GIT, READ_ONLY_GIT } from './git-permissions.pure.ts';

const DENIED_COMMANDS = [...DENIED_GIT, 'git -C', 'git --git-dir', 'git --work-tree'];

const scriptRules = (root: string, skill: string, script: string): string[] =>
  [`.claude/skills/${skill}/scripts/${script}`, `${root}/.claude/skills/${skill}/scripts/${script}`].map(
    (scriptPath) => `Bash(bash ${scriptPath}:*)`,
  );

const allowedTools = (root: string, skill: string | undefined, scripts: readonly string[]): string =>
  [
    'Read',
    'Write',
    'Edit',
    'Glob',
    'Grep',
    'Agent',
    'Task',
    'Skill',
    ...(skill === undefined ? [] : scripts.flatMap((script) => scriptRules(root, skill, script))),
    ...READ_ONLY_GIT.map((subcommand) => `Bash(git ${subcommand}:*)`),
    'Bash(ls:*)',
    'Bash(mkdir:*)',
    'Bash(date:*)',
    'Bash(test:*)',
  ].join(',');

const DISALLOWED_TOOLS = DENIED_COMMANDS.map((command) => `Bash(${command}:*)`).join(',');

const TOOLS_THAT_ACT_BEYOND_THE_RUN = ['CronCreate', 'RemoteTrigger', 'WebSearch'];

const ALLOWED_IN_ISOLATION_ONLY = ['Bash(bash:*)'];

interface ToolChanges {
  readonly alsoAllowed: readonly string[];
  readonly alsoDenied: readonly string[];
}

const IN_A_FOLDER: ToolChanges = { alsoAllowed: [], alsoDenied: [] };

const IN_ISOLATION: ToolChanges = {
  alsoAllowed: ALLOWED_IN_ISOLATION_ONLY,
  alsoDenied: TOOLS_THAT_ACT_BEYOND_THE_RUN,
};

const ISOLATED_SETTINGS = {
  disableRemoteControl: true,
  disableClaudeAiConnectors: true,
  autoMemoryEnabled: false,
  enableArtifact: false,
};

function claudeArgs(context: ArgsContext, { alsoAllowed, alsoDenied }: ToolChanges): string[] {
  const { skill, message, sessionId, root, model, effort, contextWindow, scripts } = context;
  return [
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
    [allowedTools(root, skill, scripts), ...alsoAllowed].join(','),
    '--disallowedTools',
    [DISALLOWED_TOOLS, ...alsoDenied].join(','),
    '--setting-sources',
    'project,local',
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--effort', effort]),
    ...(contextWindow === undefined ? [] : ['--autocompact', String(contextWindow)]),
  ];
}

export const claudeSpec: CliSpec = {
  binaryName: 'claude',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [1_000_000],
  skillDir: '.claude/skills',
  toolCallsObserved: true,
  traceEnvironment: (receiver, traceContent) => {
    const content = traceContent ? '1' : '0';
    return {
      ENABLE_BETA_TRACING_DETAILED: '1',
      BETA_TRACING_ENDPOINT: receiver,
      OTEL_METRICS_EXPORTER: 'none',
      OTEL_LOGS_EXPORTER: 'none',
      OTEL_LOG_USER_PROMPTS: content,
      OTEL_LOG_ASSISTANT_RESPONSES: content,
      OTEL_LOG_TOOL_DETAILS: content,
      OTEL_LOG_TOOL_CONTENT: content,
    };
  },
  args: (context) => claudeArgs(context, IN_A_FOLDER),
  parse: parseClaudeStream,
  modelAnswered: claudeModelAnswered,
  isolated: {
    access: AGENT_ACCESS.claude,
    signIn: {
      keychainService: 'hancrafted-isolated-claude',
      variable: 'CLAUDE_CODE_OAUTH_TOKEN',
      kind: 'a token from `claude setup-token`',
    },
    environment: {
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
      CLAUDE_CODE_DISABLE_CRON: '1',
      CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1',
      CLAUDE_CODE_SKIP_PROMPT_HISTORY: '1',
      ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
    },
    folders: {},
    args: (context) => [
      ...claudeArgs(context, IN_ISOLATION),
      '--no-session-persistence',
      '--strict-mcp-config',
      '--no-chrome',
      '--settings',
      JSON.stringify(ISOLATED_SETTINGS),
    ],
  },
};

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
