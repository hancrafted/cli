import path from 'node:path';
import { AGENT_ACCESS } from '../isolation/agent-access.pure.ts';
import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { copilotModelAnswered, parseCopilotStream } from './copilot-stream.pure.ts';
import { DENIED_GIT, READ_ONLY_GIT } from './git-permissions.pure.ts';

const WRITABLE_FOLDERS = ['.scratch', 'docs'];

const scopedTools = (): string[] => [
  // debt: .audit/hancrafted-monorepo.debt.md
  'shell(bash:*)',
  ...READ_ONLY_GIT.map((subcommand) => `shell(git ${subcommand})`),
  'shell(ls:*)',
  'shell(mkdir:*)',
  'shell(date:*)',
];

const ISOLATED_RESTRICTIONS = [
  '--disable-builtin-mcps',
  '--disable-client-telemetry',
  '--no-auto-update',
  '--no-remote',
  '--sync-session=off',
];

function copilotArgs(context: ArgsContext, placeFlags: readonly string[]): string[] {
  const { message, root, model, effort, contextWindow, usageReport } = context;
  return [
    '-p',
    message,
    '--output-format',
    'json',
    '--silent',
    '--no-ask-user',
    ...placeFlags,
    ...scopedTools().map((tool) => `--allow-tool=${tool}`),
    ...WRITABLE_FOLDERS.map((folder) => `--allow-tool=write(${path.join(root, folder)}/**)`),
    ...DENIED_GIT.map((command) => `--deny-tool=shell(${command})`),
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--reasoning-effort', effort]),
    ...(contextWindow === undefined ? [] : ['--context', 'long_context']),
    ...(usageReport === undefined ? [] : ['--usage-output-file', usageReport]),
  ];
}

export const copilotSpec: CliSpec = {
  binaryName: 'copilot',
  efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [1_000_000],
  skillDir: '.github/skills',
  toolCallsObserved: true,
  usageReportName: 'usage.json',
  traceEnvironment: (_receiver, traceContent) => ({
    COPILOT_OTEL_ENABLED: '1',
    COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: traceContent ? 'SPAN_ONLY' : 'NO_CONTENT',
  }),
  args: (context) => copilotArgs(context, ['--trust-folder']),
  parse: parseCopilotStream,
  modelAnswered: copilotModelAnswered,
  isolated: {
    access: AGENT_ACCESS.copilot,
    signIn: {
      keychainService: 'hancrafted-isolated-copilot',
      variable: 'COPILOT_GITHUB_TOKEN',
      kind: 'a fine-grained personal access token of GitHub with only the permission "Copilot Requests"',
    },
    environment: {
      COPILOT_ALLOW_ALL: 'false',
      COPILOT_DISABLE_LOGIN_SHELL_ENV: '1',
      GITHUB_COPILOT_PROMPT_MODE_EXTENSIONS: 'false',
      GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS: 'false',
      GITHUB_COPILOT_PROMPT_MODE_WORKSPACE_MCP: 'false',
    },
    folders: { COPILOT_HOME: 'copilot', COPILOT_CACHE_HOME: 'copilot-cache' },
    args: (context) => copilotArgs(context, ISOLATED_RESTRICTIONS),
  },
};
