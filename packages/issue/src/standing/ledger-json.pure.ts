import { anyText, dateTime, filledText, listOf, objectOf, oneOf, valueAt } from '../config/shape.pure.ts';
import type { ShapeCheck } from '../config/shape.types.ts';
import { documentFrom, versionShape } from '../record/decision-json.pure.ts';
import type { LedgerEntry } from './ledger.types.ts';

const seen = { kind: oneOf('earned', 'fallen'), part: filledText, at: dateTime, version: versionShape };

const proof = objectOf({
  required: { from: dateTime },
  optional: { score: objectOf({ required: { at: filledText, progress: anyText } }), tickets: listOf(filledText) },
});

const earned = objectOf({ required: { ...seen, bar: filledText, proof }, optional: { setHash: filledText } });

const fallen = objectOf({ required: { ...seen, why: filledText } });

const entry: ShapeCheck = (value, path) => (valueAt(value, 'kind') === 'fallen' ? fallen : earned)(value, path);

export const entryFrom = (text: string): LedgerEntry | string => documentFrom(text, entry) as LedgerEntry | string;
