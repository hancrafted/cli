import { AGENT_ACCESS } from '../isolation/agent-access.pure.ts';
import type { ArgsContext, CliSpec } from './agent-cli.types.ts';
import { parseCodexStream } from './codex-stream.pure.ts';

const PERSONAL_FEATURES = ['apps', 'plugins', 'hooks', 'memories'];

const mentioned = (message: string, skill: string | undefined): string =>
  skill !== undefined && message.startsWith(`/${skill} `) ? `$${message.slice(1)}` : message;

const ISOLATED_RESTRICTIONS = [
  '--no-read-memories',
  '--disable',
  'remote_plugin',
  '--disable',
  'shell_snapshot',
  '-c',
  'analytics.enabled=false',
  '-c',
  'check_for_update_on_startup=false',
  '-c',
  'feedback.enabled=false',
  '-c',
  'history.persistence="none"',
];

interface PlaceFlags {
  readonly beforeExec: readonly string[];
  readonly afterExec: readonly string[];
}

const IN_A_FOLDER: PlaceFlags = { beforeExec: [], afterExec: [] };

function codexArgs(context: ArgsContext, { beforeExec, afterExec }: PlaceFlags): string[] {
  const { skill, message, model, effort, contextWindow } = context;
  return [
    '--ask-for-approval',
    'never',
    ...beforeExec,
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
    ...afterExec,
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
  args: (context) => codexArgs(context, IN_A_FOLDER),
  parse: parseCodexStream,
  isolated: {
    access: AGENT_ACCESS.codex,
    environment: {},
    args: (context) => codexArgs(context, { beforeExec: ['--no-daemon'], afterExec: ISOLATED_RESTRICTIONS }),
  },
};
