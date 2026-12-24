import type { AbsolutePath } from '@hancrafted/kernel';
import { ancestors, under } from '../absolute.pure.ts';
import { capturingKeys, captureWarning, unreadableSettingsWarning } from '../copilot-capture.pure.ts';
import { isGitVariable } from '../git-environment.ts';
import type { AgentSettings } from '../settings.types.ts';
import { binaryFor } from './agent-choice.ts';
import { FAILED_TESTS_CODE } from './exit-code.pure.ts';
import type { Args } from './cli-args.pure.ts';
import { judgeAgentFrom, type JudgeAgentName } from './judge-config.pure.ts';
import { missingPromptfoo, versionOf, versionWarning } from './promptfoo-version.pure.ts';
import { providersToRun } from './provider-filter.pure.ts';
import type { ConfiguredProvider } from './run-config.pure.ts';
import type { RunPorts } from './run.ts';

function runEnvironment(ports: RunPorts, repo: AbsolutePath) {
  return ports.machine.baseEnvironment(
    {
      PROMPTFOO_CONFIG_DIR: under(repo, 'evals/.promptfoo/db'),
      PROMPTFOO_DISABLE_TELEMETRY: '1',
      PROMPTFOO_DISABLE_UPDATE: '1',
      PROMPTFOO_CACHE_ENABLED: 'false',
    },
    isGitVariable,
  );
}

export function evalEnvironment(ports: RunPorts, repo: AbsolutePath, compares: boolean) {
  const environment = runEnvironment(ports, repo);
  if (!compares) return environment;
  return { ...environment, PROMPTFOO_FAILED_TEST_EXIT_CODE: String(FAILED_TESTS_CODE) };
}

function findPromptfoo(ports: RunPorts, repo: AbsolutePath): AbsolutePath {
  const found = ancestors(repo)
    .map((folder) => ports.proc.which('promptfoo', folder))
    .find((candidate) => candidate !== undefined);
  if (found === undefined) throw new Error(missingPromptfoo(repo).trim());
  return found;
}

async function installedVersionWarning(
  ports: RunPorts,
  promptfoo: AbsolutePath,
  repo: AbsolutePath,
): Promise<string | undefined> {
  const result = await ports.proc.run({
    command: promptfoo,
    args: ['--version'],
    cwd: repo,
    environment: runEnvironment(ports, repo),
    output: 'capture',
  });
  return versionWarning(result.code === 0 ? versionOf(result.stdout) : undefined);
}

interface CopilotSettingsCheck {
  readonly keys: readonly string[];
  readonly warnings: readonly string[];
}

function copilotSettingsFile(ports: RunPorts): AbsolutePath | undefined {
  const { COPILOT_HOME: copilotHome, HOME: home } = ports.machine.variables;
  const folder = copilotHome ?? (home === undefined ? undefined : under(home as AbsolutePath, '.copilot'));
  return folder === undefined ? undefined : under(folder as AbsolutePath, 'settings.json');
}

function checkCopilotSettings(ports: RunPorts, file: AbsolutePath): CopilotSettingsCheck {
  const read = ports.fs.read(file);
  if (read.kind === 'missing') return { keys: [], warnings: [] };
  const keys = read.kind === 'text' ? capturingKeys(read.text) : undefined;
  if (keys === undefined) return { keys: [], warnings: [unreadableSettingsWarning(file)] };
  return { keys, warnings: keys.length > 0 ? [captureWarning(file, keys)] : [] };
}

function copilotSettingsCheck(ports: RunPorts, agents: readonly string[], args: Args): CopilotSettingsCheck {
  const file = args.traceContent || !agents.includes('copilot') ? undefined : copilotSettingsFile(ports);
  return file === undefined ? { keys: [], warnings: [] } : checkCopilotSettings(ports, file);
}

export interface Tooling {
  readonly providers: readonly ConfiguredProvider[];
  readonly judgeAgent: JudgeAgentName;
  readonly promptfoo: AbsolutePath;
  readonly warnings: readonly string[];
  readonly copilotCapture: readonly string[];
}

export async function checkTooling(
  ports: RunPorts,
  settings: AgentSettings,
  run: { repo: AbsolutePath; providers: readonly ConfiguredProvider[]; args: Args },
): Promise<Tooling> {
  const judgeAgent = judgeAgentFrom(settings.judgeAgent);
  const chosen = providersToRun(run.providers, run.args.passthrough);
  for (const { agent } of chosen) binaryFor(agent, settings);
  const promptfoo = findPromptfoo(ports, run.repo);
  const versionNotice = await installedVersionWarning(ports, promptfoo, run.repo);
  const agents = chosen.map(({ agent }) => agent);
  const copilot = copilotSettingsCheck(ports, agents, run.args);
  const warnings = [...(versionNotice === undefined ? [] : [versionNotice]), ...copilot.warnings];
  return { providers: chosen, judgeAgent, promptfoo, warnings, copilotCapture: copilot.keys };
}
