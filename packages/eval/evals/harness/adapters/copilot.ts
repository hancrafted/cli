import path from 'node:path';
import {
  binaryFromSettings,
  createCliAgent,
  DENIED_GIT,
  READ_ONLY_GIT,
  type AgentOptions,
  type AgentPorts,
  type ArgsContext,
  type CliSpec,
} from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseCopilotStream } from './copilot-stream.pure.ts';

const WRITABLE_FOLDERS = ['.scratch', 'docs'];
export const PERSONAL_VARIABLES = ['COPILOT_SKILLS_DIRS', 'COPILOT_CUSTOM_INSTRUCTIONS_DIRS'];

const scopedTools = (skill: string, scripts: readonly string[]): string[] => [
  ...scripts.map((script) => `shell(bash .github/skills/${skill}/scripts/${script}:*)`),
  ...READ_ONLY_GIT.map((subcommand) => `shell(git ${subcommand})`),
  'shell(ls:*)',
  'shell(mkdir:*)',
  'shell(date:*)',
];

const printArgs = (
  { skill, message, root, model, effort, scripts, writable = [] }: ArgsContext,
  output: readonly string[],
): string[] => [
  '-p',
  message,
  ...output,
  '--no-ask-user',
  '--trust-folder',
  ...scopedTools(skill, scripts).map((tool) => `--allow-tool=${tool}`),
  ...[...new Set([...WRITABLE_FOLDERS, ...writable])].map(
    (folder) => `--allow-tool=write(${path.join(root, folder)}/**)`,
  ),
  ...DENIED_GIT.map((command) => `--deny-tool=shell(${command})`),
  ...(model === undefined ? [] : ['--model', model]),
  ...(effort === undefined ? [] : ['--reasoning-effort', effort]),
];

export const copilotSpec: CliSpec = {
  binaryName: 'copilot',
  efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  binary: (settings) => binaryFromSettings('copilot', settings.copilotBinary, settings),
  skillDir: '.github/skills',
  toolCallsObserved: false,
  traceEnvironment: (_receiver, traceContent) => ({
    COPILOT_OTEL_ENABLED: '1',
    COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: traceContent ? 'SPAN_ONLY' : 'NO_CONTENT',
  }),
  args: (context) => printArgs(context, ['--silent']),
  parse: (stdout) => ({ output: stdout.trim(), toolCalls: [] }),
  collection: {
    agentId: 'github-copilot',
    skillDir: '.agents/skills',
    settingsFolderVariable: 'COPILOT_HOME',
    personalVariables: PERSONAL_VARIABLES,
    args: (context) => printArgs(context, ['--output-format', 'json']),
    parse: parseCopilotStream,
  },
};

export const copilotAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(copilotSpec, ports, options);
