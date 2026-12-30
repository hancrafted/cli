import {
  aNumber,
  anyText,
  filledText,
  listOf,
  mapOf,
  objectOf,
  textMatching,
  trueOrFalse,
} from '../config/shape.pure.ts';
import type { AlreadySolved, ParsedReplaySet, ReplayDocuments, ReplaySet } from './replay-set.types.ts';

const FOLDER_NAME = /^[a-z0-9][a-z0-9._-]*$/;

const caseShape = objectOf({
  required: {
    id: filledText,
    bug: trueOrFalse,
    seen: trueOrFalse,
    repository: textMatching(FOLDER_NAME, 'must be the name of a folder, in small letters'),
    before: filledText,
    after: filledText,
    ticket: objectOf({ required: { title: filledText, body: anyText } }),
    source: objectOf({ required: { url: filledText } }),
  },
});

const setShape = objectOf({
  required: {
    prepare: mapOf(listOf(filledText)),
    bars: objectOf({ required: { bugs: aNumber, unconfirmed: aNumber } }),
    cases: listOf(caseShape),
  },
  optional: { notes: listOf(filledText) },
});

const HASH = /^[0-9a-f]{64}$/;

const solvedShape = listOf(
  objectOf({
    required: {
      case: filledText,
      script: textMatching(HASH, 'must be the hash of a script, as the report prints it'),
      reason: filledText,
      by: filledText,
    },
  }),
);

const FULL_COMMIT = /^[0-9a-f]{40}$/;

function setProblems({ cases, prepare }: ReplaySet): readonly string[] {
  const ids = cases.map((each) => each.id);
  return [
    ...ids.filter((id, index) => ids.indexOf(id) !== index).map((id) => `set.json: two cases are called ${id}`),
    ...cases.flatMap(({ id, before, after, repository }) => [
      ...[before, after]
        .filter((commit) => !FULL_COMMIT.test(commit))
        .map((commit) => `set.json: ${id} needs full commits, not ${JSON.stringify(commit)}`),
      ...(Object.hasOwn(prepare, repository) ? [] : [`set.json: prepare has nothing for ${repository}`]),
    ]),
  ];
}

const unknownCases = (solved: readonly AlreadySolved[], { cases }: ReplaySet): readonly string[] =>
  solved
    .filter((entry) => !cases.some(({ id }) => id === entry.case))
    .map((entry) => `already-solved.json: the set has no case ${JSON.stringify(entry.case)}`);

const repeatedScripts = (solved: readonly AlreadySolved[]): readonly string[] =>
  solved
    .filter((entry, index) =>
      solved.slice(0, index).some((other) => other.case === entry.case && other.script === entry.script),
    )
    .map((entry) => `already-solved.json: ${entry.case} has two entries for the script ${entry.script}`);

export function parseReplaySet({ set, solved }: ReplayDocuments): ParsedReplaySet {
  const shape = [...setShape(set, 'set.json'), ...solvedShape(solved, 'already-solved.json')];
  if (shape.length > 0) return { kind: 'refused', problems: shape };
  const replay = set as ReplaySet;
  const entries = solved as readonly AlreadySolved[];
  const problems = [...setProblems(replay), ...unknownCases(entries, replay), ...repeatedScripts(entries)];
  return problems.length === 0 ? { kind: 'parsed', set: replay, solved: entries } : { kind: 'refused', problems };
}
