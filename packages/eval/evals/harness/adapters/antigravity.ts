import {
  binaryFromSettings,
  createCliAgent,
  DENIED_GIT,
  type AgentOptions,
  type AgentPorts,
  type CliSpec,
} from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseAntigravityStream } from './antigravity-stream.pure.ts';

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

export const antigravitySpec: CliSpec = {
  binaryName: 'agy',
  efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [],
  binary: (settings) => binaryFromSettings('antigravity', settings.antigravityBinary, settings),
  skillDir: '.agents/skills',
  workspaceFiles: { '.agents/hooks.json': JSON.stringify(SANDBOX_HOOKS) },
  toolCallsObserved: true,
  args: ({ message, model, effort }) => [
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
  ],
  parse: parseAntigravityStream,
};

export const antigravityAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(antigravitySpec, ports, options);
