import path from 'node:path';
import {
  binaryFromEnvironment,
  createCliAgent,
  DENIED_GIT,
  READ_ONLY_GIT,
  type AgentOptions,
  type CliSpec,
} from '../cli-agent.ts';
import type { Agent } from '../ports.ts';

const WRITABLE_FOLDERS = ['.scratch', 'docs'];

const scopedTools = (skill: string, scripts: readonly string[]): string[] => [
  ...scripts.map((script) => `shell(bash .github/skills/${skill}/scripts/${script}:*)`),
  ...READ_ONLY_GIT.map((subcommand) => `shell(git ${subcommand})`),
  'shell(ls:*)',
  'shell(mkdir:*)',
  'shell(date:*)',
];

export const copilotSpec: CliSpec = {
  binaryName: 'copilot',
  efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  binary: (environment) => binaryFromEnvironment('copilot', 'EVALS_COPILOT_BIN', environment),
  skillDir: '.github/skills',
  toolCallsObserved: false,
  traceEnvironment: {
    COPILOT_OTEL_ENABLED: '1',
    COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: 'SPAN_ONLY',
  },
  args: ({ skill, message, root, model, effort, scripts }) => [
    '-p',
    message,
    '--silent',
    '--no-ask-user',
    '--trust-folder',
    ...scopedTools(skill, scripts).map((tool) => `--allow-tool=${tool}`),
    ...WRITABLE_FOLDERS.map((folder) => `--allow-tool=write(${path.join(root, folder)}/**)`),
    ...DENIED_GIT.map((command) => `--deny-tool=shell(${command})`),
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--reasoning-effort', effort]),
  ],
  parse: (stdout) => ({ output: stdout.trim(), toolCalls: [] }),
};

export const copilotAgent = (options: AgentOptions): Agent => createCliAgent(copilotSpec, options);
