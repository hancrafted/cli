import { AGENT_ACCESS } from '../isolation/agent-access.pure.ts';
import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { parseAntigravityStream } from './antigravity-stream.pure.ts';
import { DENIED_GIT } from './git-permissions.pure.ts';

const SANDBOXED_SETTINGS = {
  agentMode: 'accept-edits',
  toolPermission: 'proceed-in-sandbox',
  enableTerminalSandbox: true,
  useG1Credits: false,
  permissions: { allow: [], ask: [], deny: DENIED_GIT.map((command) => `command(${command})`) },
};

const REFUSAL = JSON.stringify({ decision: 'deny', reason: 'This run allows commands inside the sandbox only.' });

const REFUSE_SANDBOX_BYPASS = `if grep -Eq '"BypassSandbox" *: *"?true'; then printf '%s' '${REFUSAL}'; else printf '{}'; fi`;

const SANDBOX_HOOKS = {
  'eval-sandbox': {
    PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: REFUSE_SANDBOX_BYPASS }] }],
  },
};

function antigravityArgs({ message, model, effort }: ArgsContext): string[] {
  return [
    '-p',
    message,
    '--output-format',
    'stream-json',
    '--no-server',
    '--sandbox',
    '--mode',
    'accept-edits',
    '--settings',
    JSON.stringify(SANDBOXED_SETTINGS),
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--effort', effort]),
  ];
}

export const antigravitySpec: CliSpec = {
  binaryName: 'agy',
  efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [],
  skillDir: '.agents/skills',
  workspaceFiles: { '.agents/hooks.json': JSON.stringify(SANDBOX_HOOKS) },
  toolCallsObserved: true,
  args: antigravityArgs,
  parse: parseAntigravityStream,
  isolated: {
    access: AGENT_ACCESS.antigravity,
    environment: { AGY_CLI_DISABLE_AUTO_UPDATE: 'true', ANTIGRAVITY_DISABLE_TELEMETRY: 'true' },
    args: antigravityArgs,
  },
};
