import type { Support } from '../../../../tooling/acceptance/cases.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { support as shared } from './setups.ts';

export const runRecordSupport: Support = { ...shared, observe: observeRunRecords };
