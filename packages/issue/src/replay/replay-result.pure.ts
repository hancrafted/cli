import {
  aNumber,
  anyText,
  filledText,
  isRecord,
  listOf,
  mapOf,
  objectOf,
  oneOf,
  trueOrFalse,
  valueAt,
} from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import { measuredShape, proposalShape } from '../score/result.pure.ts';
import type { Graded, ReplayResult, ReplayRun } from './replay-result.types.ts';

const orNull =
  (check: ShapeCheck): ShapeCheck =>
  (value, path) =>
    value === null ? [] : check(value, path);

const anything: ShapeCheck = () => [];

const reasons = { reasons: listOf(anyText), publicReasons: listOf(anyText) };

const usable = objectOf({
  required: { result: oneOf('holds', 'does not hold'), exitCode: aNumber, output: anyText, reasons: listOf(anyText) },
});

const GRADES: Readonly<Record<Graded['result'], ShapeCheck>> = {
  holds: usable,
  'does not hold': usable,
  unusable: objectOf({ required: { result: anyText, ...reasons } }),
  'not graded': objectOf({ required: { result: anyText, ...reasons }, optional: { unended: trueOrFalse } }),
};

const oneShapeOf =
  (key: string, shapes: Readonly<Record<string, ShapeCheck>>): ShapeCheck =>
  (value, path) => {
    const name = isRecord(value) ? value[key] : undefined;
    const shape = typeof name === 'string' && Object.hasOwn(shapes, name) ? shapes[name] : undefined;
    const unknown = objectOf({ required: { [key]: oneOf(...Object.keys(shapes)) }, othersAllowed: true });
    return (shape ?? unknown)(value, path);
  };

const graded = oneShapeOf('result', GRADES);

const quoted = (...names: readonly string[]): ShapeCheck =>
  objectOf({ required: Object.fromEntries(names.map((name) => [name, anyText])) });

const offeredCheck: ShapeCheck = (value, path) =>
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

const RESULTS_OF_SCRIPTS: Readonly<Record<'check' | 'gone', ShapeCheck>> = {
  check: objectOf({ required: { old: graded, new: graded } }),
  gone: objectOf({ required: { old: graded }, optional: { new: graded } }),
};

const proposed: ShapeCheck = (value, path) => {
  const offered = valueAt(value, 'evidence');
  const results = Object.entries(RESULTS_OF_SCRIPTS).filter(
    ([name]) => valueAt(valueAt(offered, name), 'script') !== undefined,
  );
  return objectOf({
    required: { kind: anyText, proposal: proposalShape, evidence, ...Object.fromEntries(results) },
    optional: {
      ...kept,
      conclusion: oneOf('solved', 'gone', 'ready', 'otherwise'),
      unmet: listOf(anyText),
    },
  })(value, path);
};

const SHAPES: Readonly<Record<ReplayRun['kind'], ShapeCheck>> = {
  answered: objectOf({ required: { kind: anyText, answer }, optional: { ...kept, problems } }),
  refused: failedRun('refused'),
  'run-failed': failedRun('run-failed'),
  'not-started': failedRun('not-started'),
  proposed,
};

const run = oneShapeOf('kind', SHAPES);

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
