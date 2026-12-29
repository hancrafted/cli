const COPILOT_MODELS: Readonly<Record<string, string>> = {
  sonnet: 'claude-sonnet-5.5',
  opus: 'claude-opus-5.5',
  haiku: 'claude-haiku-5.5',
};

export const copilotModelFor = (model: string | undefined): string | undefined =>
  model === undefined ? undefined : (COPILOT_MODELS[model] ?? model);

export const copilotJudgeArgs = (prompt: string, model: string | undefined): string[] => {
  const copilotModel = copilotModelFor(model);
  return ['-p', prompt, '--silent', '--no-ask-user', ...(copilotModel === undefined ? [] : ['--model', copilotModel])];
};
