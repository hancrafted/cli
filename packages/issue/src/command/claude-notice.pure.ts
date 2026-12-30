import type { FsRead } from '@hancrafted/kernel';

const RULE = 'on Claude only when the user asks for it';

export function claudeNotice(agentsFile: FsRead): string {
  const hasRule = agentsFile.kind === 'text' && agentsFile.text.replace(/\s+/g, ' ').includes(RULE);
  return hasRule
    ? 'a run on Claude spends its weekly and its 5-hour limit; AGENTS.md allows a run on Claude only when the Maintainer asks for it'
    : 'a run on Claude uses your own quota: its weekly and its 5-hour limit';
}
