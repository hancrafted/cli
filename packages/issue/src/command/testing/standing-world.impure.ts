import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { BarConfig } from '../../config/config.types.ts';
import { scoreText, SET_TEXT } from '../../fixtures/standing-fixtures.pure.ts';
import type { ScoreSeed } from '../../fixtures/standing-fixtures.types.ts';
import { configDocument } from '../../fixtures/triage-fixtures.pure.ts';
import { LEDGER, SCORES, SET_FILE, triageWorld } from '../../fixtures/triage-world.impure.ts';
import type { WorldChanges } from '../../fixtures/triage-world.types.ts';
import type { LedgerEntry } from '../../standing/ledger.types.ts';
import type { Standing } from '../../standing/standing.types.ts';
import type { Subject } from './standing-world.types.ts';

const MINUTE = 60_000;

export const HOUR = 3_600_000;

const solved = { run: () => ({ exitCode: 10 }) };

export const unsolved = { run: () => ({ exitCode: 20 }) };

export const world = (changes: WorldChanges = {}) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: {}, evidence: solved, ...changes },
  );

export async function triage(subject: Subject, number: number, ...flags: string[]) {
  if (!subject.github.tickets.has(number)) subject.github.add(number);
  const result = await subject.run('triage', String(number), '--write', ...flags);
  await subject.spend(MINUTE);
  return result;
}

export async function summaryOf(subject: Subject, ...flags: string[]) {
  const { out } = await subject.run('summary', '--json', ...flags);
  const { parts, held } = JSON.parse(out) as { readonly parts: readonly Standing[]; readonly held: readonly string[] };
  return { held, parts: Object.fromEntries(parts.map((each) => [each.part, each])) };
}

export const isClosed = (subject: Subject, number: number): boolean =>
  subject.github.tickets.get(number)?.open === false;

export async function agreed(subject: Subject, number: number, ...flags: string[]): Promise<readonly unknown[]> {
  const { parts } = await summaryOf(subject, ...flags);
  await triage(subject, number, ...flags);
  return [parts.closing?.now, isClosed(subject, number) ? 2 : 1];
}

export function measure(subject: Subject, name: string, seed: Partial<ScoreSeed>): void {
  const fields = configDocument().fields as unknown as ScoreSeed['fields'];
  const text = scoreText({ hash: subject.ports.hash, fields, skill: '# Triage', ...seed });
  subject.ports.fs.write(`${SCORES}/${name}.json` as AbsolutePath, text);
}

export const OTHER_SET = `${SET_TEXT}\n`;

export const useSet = (subject: Subject, set: string): void => subject.ports.fs.write(SET_FILE, set);

export const withBars =
  (bars: Readonly<Record<string, BarConfig>>): NonNullable<WorldChanges['tweak']> =>
  (document) => ({
    ...document,
    parts: Object.fromEntries(
      Object.entries(document.parts).map(([name, part]) => [name, { ...part, ...(bars[name] && { bar: bars[name] }) }]),
    ),
  });

export const timeIn = (subject: Subject): string => new Date(subject.ports.clock.now()).toISOString();

export async function newSince(subject: Subject): Promise<string> {
  await subject.spend(HOUR);
  const since = timeIn(subject);
  await subject.spend(1000);
  return since;
}

export function ledgerIn({ ports }: Subject): readonly LedgerEntry[] {
  return (ports.fs.list(LEDGER) ?? []).map(({ name }) => {
    const read = ports.fs.read(`${LEDGER}/${name}` as AbsolutePath);
    return JSON.parse(read.kind === 'text' ? read.text : '{}') as LedgerEntry;
  });
}

export const kindsIn = (subject: Subject, part: string): readonly string[] =>
  ledgerIn(subject)
    .filter((each) => each.part === part)
    .toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at))
    .map(({ kind }) => kind);

export async function callsOf(subject: Subject, ...argv: string[]) {
  const before = subject.calls().length;
  await subject.run(...argv);
  const after = subject.calls().slice(before);
  const kinds = { list: /--state all/, view: /^issue view/, events: /events/, graphql: /graphql/ };
  const each = Object.entries(kinds).map(([kind, pattern]) => [
    kind,
    after.filter((call) => pattern.test(call)).length,
  ]);
  return { ...(Object.fromEntries(each) as Record<keyof typeof kinds, number>), all: after.length };
}
