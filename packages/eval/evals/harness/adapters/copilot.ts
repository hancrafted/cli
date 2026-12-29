import path from 'node:path';
import {
  binaryFromSettings,
  createCliAgent,
  DENIED_GIT,
  READ_ONLY_GIT,
  type AgentOptions,
  type AgentPorts,
  type CliSpec,
} from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseCopilotStream } from './copilot-stream.pure.ts';

const WRITABLE_FOLDERS = ['.scratch', 'docs'];

const scopedTools = (): string[] => [
  // debt: .audit/hancrafted-monorepo.debt.md
  'shell(bash:*)',
  ...READ_ONLY_GIT.map((subcommand) => `shell(git ${subcommand})`),
  'shell(ls:*)',
  'shell(mkdir:*)',
  'shell(date:*)',
];

export const copilotSpec: CliSpec = {
  binaryName: 'copilot',
  efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [1_000_000],
  binary: (settings) => binaryFromSettings('copilot', settings.copilotBinary, settings),
  skillDir: '.github/skills',
  toolCallsObserved: true,
  traceEnvironment: (_receiver, traceContent) => ({
    COPILOT_OTEL_ENABLED: '1',
    COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: traceContent ? 'SPAN_ONLY' : 'NO_CONTENT',
  }),
  args: ({ message, root, model, effort, contextWindow }) => [
    '-p',
    message,
    '--output-format',
    'json',
    '--silent',
    '--no-ask-user',
    '--trust-folder',
    ...scopedTools().map((tool) => `--allow-tool=${tool}`),
    ...WRITABLE_FOLDERS.map((folder) => `--allow-tool=write(${path.join(root, folder)}/**)`),
    ...DENIED_GIT.map((command) => `--deny-tool=shell(${command})`),
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--reasoning-effort', effort]),
    ...(contextWindow === undefined ? [] : ['--context', 'long_context']),
  ],
  parse: parseCopilotStream,
};

export const copilotAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(copilotSpec, ports, options);
