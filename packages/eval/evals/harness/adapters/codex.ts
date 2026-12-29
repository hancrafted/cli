import { binaryFromSettings, createCliAgent, type AgentOptions, type AgentPorts, type CliSpec } from '../cli-agent.ts';
import type { Agent } from '../ports.ts';
import { parseCodexStream } from './codex-stream.pure.ts';

const PERSONAL_FEATURES = ['apps', 'plugins', 'hooks', 'memories'];

const mentioned = (message: string, skill: string): string =>
  message.startsWith(`/${skill} `) ? `$${message.slice(1)}` : message;

export const codexSpec: CliSpec = {
  binaryName: 'codex',
  efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [872_000],
  binary: (settings) => binaryFromSettings('codex', settings.codexBinary, settings),
  skillDir: '.agents/skills',
  toolCallsObserved: true,
  args: ({ skill, message, model, effort, contextWindow }) => [
    '--ask-for-approval',
    'never',
    'exec',
    '--json',
    '--ephemeral',
    '--ignore-user-config',
    '--ignore-rules',
    '--sandbox',
    'workspace-write',
    '--web-search',
    'disabled',
    ...PERSONAL_FEATURES.flatMap((feature) => ['--disable', feature]),
    ...(model === undefined ? [] : ['--model', model]),
    ...(effort === undefined ? [] : ['--effort', effort]),
    ...(contextWindow === undefined ? [] : ['-c', `model_context_window=${contextWindow}`]),
    mentioned(message, skill),
  ],
  parse: parseCodexStream,
};

export const codexAgent = (ports: AgentPorts, options: AgentOptions): Agent =>
  createCliAgent(codexSpec, ports, options);
