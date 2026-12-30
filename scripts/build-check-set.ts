import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkSetOf, type TicketList, type TicketRow, type TicketText } from './check-set.ts';

const FOLDER = 'evals/issue/checks';

const FORMATTER = join('node_modules', '.bin', 'oxfmt');

function textOf({ repository, ticket }: TicketRow): TicketText {
  const args = ['issue', 'view', String(ticket), '-R', `hancrafted/${repository}`, '--json', 'title,body,url'];
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8' })) as TicketText;
}

const list = JSON.parse(readFileSync(join(FOLDER, 'tickets.json'), 'utf8')) as TicketList;
const file = join(FOLDER, 'set.json');
const set = checkSetOf(list, textOf);
writeFileSync(file, `${JSON.stringify(set, undefined, 2)}\n`);
execFileSync(FORMATTER, [file]);
console.log(`cases: ${set.cases.length}, bugs: ${set.cases.filter(({ bug }) => bug).length}`);
