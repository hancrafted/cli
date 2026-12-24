import type { EvalSettings } from '@hancrafted/eval';

type Variables = Readonly<Record<string, string | undefined>>;

const present = (value: string | undefined): string | undefined =>
  value === undefined || value === '' ? undefined : value;

export function evalSettingsOf(variables: Variables): EvalSettings {
  const claudeBinary = present(variables.EVALS_CLAUDE_BIN);
  const copilotBinary = present(variables.EVALS_COPILOT_BIN);
  const judgeAgent = present(variables.EVALS_JUDGE_AGENT);
  return {
    live: variables.EVALS_LIVE === '1',
    ...(claudeBinary === undefined ? {} : { claudeBinary }),
    ...(copilotBinary === undefined ? {} : { copilotBinary }),
    ...(judgeAgent === undefined ? {} : { judgeAgent }),
  };
}
