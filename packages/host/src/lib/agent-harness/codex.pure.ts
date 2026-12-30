import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { parseCodexStream } from './codex-stream.pure.ts';

const PERSONAL_FEATURES = ['apps', 'plugins', 'hooks', 'memories'];

const mentioned = (message: string, skill: string | undefined): string =>
  skill !== undefined && message.startsWith(`/${skill} `) ? `$${message.slice(1)}` : message;

function codexArgs(context: ArgsContext): string[] {
  const { skill, message, model, effort, contextWindow } = context;
  return [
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
  ];
}

export const codexSpec: CliSpec = {
  binaryName: 'codex',
  efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
  contextWindows: [872_000],
  skillDir: '.agents/skills',
  toolCallsObserved: true,
  args: codexArgs,
  parse: parseCodexStream,
};
