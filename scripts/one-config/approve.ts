import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { type Approval, approvalsOf } from '../acceptance-lock.ts';

const CHANGES = 'scripts/acceptance-changes.json';
const REFUSAL = /^(.+?): (?:added|changed|removed) since .* sha256 "([^"]+)" and approvedIn\.$/;

export function approvedTexts(paths: readonly string[], approvedIn: string): string {
  const { stderr } = spawnSync(process.execPath, ['scripts/check-acceptance-lock.ts'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const refused = stderr.split('\n').flatMap((line): Approval[] => {
    const [, path, sha256] = REFUSAL.exec(line) ?? [];
    return path !== undefined && sha256 !== undefined && paths.some((folder) => path.startsWith(folder))
      ? [{ path, sha256, approvedIn }]
      : [];
  });
  const kept = approvalsOf(JSON.parse(readFileSync(CHANGES, 'utf8'))).filter(
    ({ path }) => !refused.some((approval) => approval.path === path),
  );
  return `${JSON.stringify([...kept, ...refused], null, 2)}\n`;
}
