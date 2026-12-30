import type { Version } from './verdict.types.ts';

export const versionOf = ({ agent, model, effort, skillHash, fieldsHash }: Version): Version => ({
  agent,
  model,
  effort,
  skillHash,
  fieldsHash,
});
