import type { PartConfig, ScoreName, TriageConfig } from '../config/config.types.ts';
import { heldReason, movesThatCount } from '../evidence/held-parts.pure.ts';
import type { Version } from '../record/verdict.types.ts';
import { beforeSince, confirmedInARow, onePerTicket, overruledOfLast, sinceSwitch } from './counted.pure.ts';
import type { Facts, ScoreOfVersion, Overruled, Standing, Standings } from './standing.types.ts';

const UNKNOWN_MODELS: readonly string[] = ['', 'auto', 'default'];

export const isKnownModel = (model: string | null): boolean => model !== null && !UNKNOWN_MODELS.includes(model);

const VERSION_NAMES: Readonly<Record<keyof Version, string>> = {
  agent: 'agent',
  model: 'model',
  effort: 'effort',
  skillHash: 'skill',
  fieldsHash: '`fields` in the config',
};

const differingIn = (left: Version, right: Version): readonly string[] =>
  (Object.keys(VERSION_NAMES) as readonly (keyof Version)[])
    .filter((key) => left[key] !== right[key])
    .map((key) => VERSION_NAMES[key]);

const isSameVersion = (left: Version, right: Version): boolean => differingIn(left, right).length === 0;

const SCORE_NAMES: Readonly<Record<ScoreName, string>> = { labels: 'label score', checks: 'check score' };

const newestOf = (measured: readonly ScoreOfVersion[]): ScoreOfVersion | undefined =>
  measured.toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at)).at(-1);

const measuredToday = ({ measured, version, setHashes }: Facts, score: ScoreName): readonly ScoreOfVersion[] =>
  measured.filter(
    (each) => each.score === score && each.setHash === setHashes[score] && isSameVersion(each.version, version),
  );

function withoutScore(facts: Facts, score: ScoreName): string {
  const met = newestOf(facts.measured.filter((each) => each.score === score && each.met));
  const name = SCORE_NAMES[score];
  if (met === undefined) return `no ${name} of this version on today's set is measured`;
  const differing = differingIn(met.version, facts.version);
  if (differing.length > 0) return `the ${name} that met its bar had another ${differing.join(' and ')} than now`;
  return `the ${name} that met its bar was measured on another set than today's`;
}

function scoreProblem(facts: Facts, score: ScoreName, since: string): string | undefined {
  const today = measuredToday(facts, score);
  const earned = newestOf(today.filter(({ at }) => Date.parse(at) < Date.parse(since)));
  if (earned?.met === true) return undefined;
  const name = SCORE_NAMES[score];
  if (earned !== undefined)
    return `the newest ${name} of this version before ${since} missed its bar: ${earned.progress}`;
  if (today.some(({ met }) => met)) return `this version met the ${name} only after ${since}, so set a new since`;
  return withoutScore(facts, score);
}

const verdictsFor = ({ verdicts, version }: Facts, part: string) =>
  verdicts.filter((each) => each.part === part && isSameVersion(each.version, version));

function rowProblem(facts: Facts, part: string, { bar, since = '' }: PartConfig): string | undefined {
  const needed = bar?.confirmed;
  if (needed === undefined || facts.unread !== undefined) return undefined;
  const row = confirmedInARow(onePerTicket(beforeSince(verdictsFor(facts, part), since)));
  return row >= needed
    ? undefined
    : `${row} of ${needed} tickets of this version were confirmed in a row before ${since}`;
}

function earningProblems(facts: Facts, part: string, config: PartConfig): readonly string[] {
  const { bar, since = '' } = config;
  const score = bar?.score;
  return [score === undefined ? undefined : scoreProblem(facts, score, since), rowProblem(facts, part, config)].filter(
    (each) => each !== undefined,
  );
}

function overruledSince(facts: Facts, part: string, { bar, since, fields = [] }: PartConfig): readonly Overruled[] {
  const keeps = bar?.keeps;
  if (since === undefined || keeps === undefined) return [];
  const counted = onePerTicket(sinceSwitch(verdictsFor(facts, part), since));
  const each = fields.length === 0 ? [undefined] : fields;
  return each.map((field) => overruledOfLast(counted, keeps, field));
}

const movedBy = ({ config, records }: Facts, part: string): ReadonlySet<string> =>
  new Set(movesThatCount(config, records, part).map(({ id }) => id));

function holdsOf(facts: Facts, part: string): ReadonlyMap<string, string> {
  const counting = movedBy(facts, part);
  const settled = facts.settled.filter(({ move }) => counting.has(move.id));
  const tickets = [...new Set(settled.map(({ move }) => move.ticket))];
  return new Map(
    tickets.flatMap((ticket) => {
      const own = settled.filter(({ move }) => move.ticket === ticket);
      const reason = heldReason(facts.config, part, own);
      return reason === undefined ? [] : [[ticket, reason] as const];
    }),
  );
}

function fallenProblems(facts: Facts, part: string, config: PartConfig): readonly string[] {
  const { bar, since = '' } = config;
  if (bar?.keeps !== undefined) {
    return overruledSince(facts, part, config)
      .filter(({ overruled, allowed }) => overruled > allowed)
      .map(
        ({ field, overruled, of, allowed }) =>
          `${field ?? part}: ${overruled} of the last ${of} decisions were overruled since ${since}, more than ${allowed}`,
      );
  }
  const held = holdsOf(facts, part);
  return onePerTicket(sinceSwitch(verdictsFor(facts, part), since))
    .filter(({ verdict, ticket }) => verdict === 'overruled' && !held.has(ticket))
    .map(({ ticket }) => `a decision on ticket ${ticket} was overruled since ${since}`);
}

function unreadProblem({ unread }: Facts, { bar }: PartConfig): string | undefined {
  if (unread === undefined) return undefined;
  const fallen = bar?.keeps === undefined ? '' : ', so it is unknown whether it fell back';
  return `the verdicts cannot be read: ${unread}${fallen}`;
}

function lackingIn(facts: Facts, part: PartConfig): readonly string[] {
  const model = isKnownModel(facts.version.model) ? undefined : 'the model is not known; a run with --model names it';
  const bar = part.bar === undefined ? 'the config names no bar for it' : undefined;
  return [model, bar].filter((each) => each !== undefined);
}

function reasonsOnStepTwo(facts: Facts, part: string, config: PartConfig): readonly string[] {
  const holds = holdsOf(facts, part);
  const unread = unreadProblem(facts, config);
  const lacking = lackingIn(facts, config);
  const measured =
    lacking.length > 0
      ? []
      : [
          ...earningProblems(facts, part, config),
          ...(unread === undefined ? fallenProblems(facts, part, config) : []),
          ...(config.bar?.score === undefined ? [] : facts.problems),
        ];
  return [...holds.values(), ...(unread === undefined ? [] : [unread]), ...lacking, ...measured];
}

const isUnjudged = ({ unread, version }: Facts): boolean => unread !== undefined || !isKnownModel(version.model);

function scoreOfPart(facts: Facts, { bar }: PartConfig): string | null {
  const score = bar?.score;
  if (score === undefined) return null;
  return `${SCORE_NAMES[score]}: ${newestOf(measuredToday(facts, score))?.progress ?? 'not measured'}`;
}

function rowOfPart(facts: Facts, part: string, { bar }: PartConfig): Standing['confirmed'] {
  if (bar?.confirmed === undefined) return null;
  return isUnjudged(facts) ? 'unknown' : confirmedInARow(onePerTicket(verdictsFor(facts, part)));
}

const progressOf = (facts: Facts, part: string, config: PartConfig) => ({
  score: scoreOfPart(facts, config),
  confirmed: rowOfPart(facts, part, config),
  overruled: isUnjudged(facts) ? [] : overruledSince(facts, part, config),
});

function lowerBefore(facts: Facts, part: string, seen: readonly string[]): readonly string[] {
  const after = facts.config.parts[part]?.after ?? [];
  return after
    .filter((name) => !seen.includes(name))
    .filter((name) => standingOf(name, facts, [...seen, part]).now === 1)
    .map((name) => `it comes after ${name}, which counts as step 1`);
}

function judged(facts: Facts, part: string, seen: readonly string[]) {
  const config: PartConfig = facts.config.parts[part] ?? { step: 1 };
  if (config.step === 1) return { now: 1 as const, why: lackingIn(facts, config) };
  const why = [...reasonsOnStepTwo(facts, part, config), ...lowerBefore(facts, part, seen)];
  return { now: why.length === 0 ? (2 as const) : (1 as const), why };
}

export function standingOf(part: string, facts: Facts, seen: readonly string[] = []): Standing {
  const config: PartConfig = facts.config.parts[part] ?? { step: 1 };
  const { step: configured, bar = null, since } = config;
  const shown = since === undefined ? {} : { since };
  const { now, why } = judged(facts, part, seen);
  return { part, configured, now, why, bar, ...shown, ...progressOf(facts, part, config) };
}

export const standingsOf = (facts: Facts): Standings =>
  Object.fromEntries(Object.keys(facts.config.parts).map((part) => [part, standingOf(part, facts)]));

export const withStepsNow = (config: TriageConfig, standings: Standings): TriageConfig => ({
  ...config,
  parts: Object.fromEntries(
    Object.entries(config.parts).map(([name, part]) => [name, { ...part, step: standings[name]?.now ?? 1 }]),
  ),
});

export const fallenBack = (standings: Standings): readonly string[] =>
  Object.values(standings)
    .filter(({ configured, now }) => configured === 2 && now === 1)
    .map(({ part, why }) => `${part} behaves as on step 1, because ${why.join('; and ')}`);
