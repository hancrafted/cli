import { anyText, filledText, isRecord, listOf, mapOf, objectOf, oneOf, trueOrFalse } from '../config/shape.pure.ts';
import type { Check } from '../config/shape.types.ts';
import { measuredShape, proposalShape } from '../score/result.pure.ts';
import type { ReplayResult, ReplayRun } from './replay-result.types.ts';

const orNull =
  (check: Check): Check =>
  (value, path) =>
    value === null ? [] : check(value, path);

const anything: Check = () => [];

const graded = objectOf({
  required: { result: oneOf('holds', 'does not hold', 'unusable', 'not graded'), reasons: listOf(anyText) },
  optional: { exitCode: anything, output: anyText, unended: trueOrFalse },
});

const quoted = (...names: readonly string[]): Check =>
  objectOf({ required: Object.fromEntries(names.map((name) => [name, anyText])) });

const offeredCheck: Check = (value, path) =>
  (isRecord(value) && Object.hasOwn(value, 'none') ? quoted('none') : quoted('script', 'covers'))(value, path);

const evidence = objectOf({
  required: { check: offeredCheck, revert: objectOf({ required: { easy: trueOrFalse, reason: anyText } }) },
  optional: {
    gone: quoted('quote', 'script'),
    wanted: quoted('quote', 'source'),
    contradiction: quoted('path', 'quote', 'reason'),
  },
});

const answer = objectOf({
  required: { output: anyText, exitCode: anything, stderr: anyText, timedOut: trueOrFalse },
  optional: { modelAnswered: trueOrFalse, failure: anyText },
});

const kept = { ...measuredShape, names: oneOf('replaced', 'lost') };

const problems = listOf(anyText);

const failedRun = (kind: ReplayRun['kind']) =>
  objectOf({ required: { kind: oneOf(kind), problems }, optional: { ...kept, answer } });

const SHAPES: Readonly<Record<ReplayRun['kind'], Check>> = {
  answered: objectOf({ required: { kind: anyText, answer }, optional: { ...kept, problems } }),
  refused: failedRun('refused'),
  'run-failed': failedRun('run-failed'),
  'not-started': failedRun('not-started'),
  proposed: objectOf({
    required: { kind: anyText, proposal: proposalShape, evidence },
    optional: {
      ...kept,
      check: objectOf({ required: { old: graded, new: graded } }),
      gone: objectOf({ required: { old: graded }, optional: { new: graded } }),
      conclusion: oneOf('solved', 'gone', 'ready', 'otherwise'),
      unmet: listOf(anyText),
    },
  }),
};

const isKind = (kind: unknown): kind is ReplayRun['kind'] => typeof kind === 'string' && Object.hasOwn(SHAPES, kind);

const run: Check = (value, path) => {
  const kind = isRecord(value) ? value.kind : undefined;
  if (isKind(kind)) return SHAPES[kind](value, path);
  return objectOf({ required: { kind: oneOf(...Object.keys(SHAPES)) }, othersAllowed: true })(value, path);
};

const hashes = objectOf({ required: { set: filledText, config: filledText, skill: filledText, message: filledText } });

const resultShape = objectOf({
  required: {
    at: filledText,
    hancrafted: filledText,
    hashes,
    agent: oneOf('copilot', 'claude'),
    standIn: trueOrFalse,
    model: orNull(filledText),
    effort: orNull(anyText),
    selected: listOf(filledText),
    notSelected: listOf(filledText),
    complete: trueOrFalse,
    results: mapOf(objectOf({ required: { agent: run }, optional: { earlier: listOf(run) } })),
  },
});

export function replayResultFrom(document: unknown): ReplayResult {
  const found = resultShape(document, 'result');
  if (found.length > 0) throw new Error(found.join('; '));
  return document as ReplayResult;
}
