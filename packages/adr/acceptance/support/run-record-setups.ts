import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { support as shared } from './setups.ts';

const FIRST_START = Date.UTC(2026, 0, 1);
const SECOND_MILLISECONDS = 1000;

const NAME_LENGTH = 4;

function recordOfAnEarlierRun(index: number, runsAfterIt: number): [string, string] {
  const startedAt = new Date(FIRST_START + index * SECOND_MILLISECONDS).toISOString();
  const name = `${String(runsAfterIt).padStart(NAME_LENGTH, '0')}.json`;
  const end = { command: 'markdown check', outcome: 'succeeded', durationMilliseconds: 1, safetyLayersOff: [] };
  return [`.hancrafted/runs/${name}`, `${JSON.stringify({ version: '0.4.0', startedAt, ...end })}\n`];
}

function leaveRecords(project: string, count: number): void {
  const records = Array.from({ length: count }, (_, index) => recordOfAnEarlierRun(index, count - index - 1));
  writeFiles(project, { '.hancrafted/runs/.gitignore': '*\n', ...Object.fromEntries(records) });
}

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  '2 earlier runs left a record': (project) => leaveRecords(project, 2),
  '1000 earlier runs left a record': (project) => leaveRecords(project, 1000),
};

export const runRecordSupport: Support = { setups, observe: observeRunRecords };
