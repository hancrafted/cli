import { HISTORY_MILLISECONDS } from './history.pure.ts';
import type { Column, Sample } from './monitor.types.ts';

const COLUMN_MILLISECONDS = 5_000;
const COLUMN_COUNT = HISTORY_MILLISECONDS / COLUMN_MILLISECONDS;

export const heldIn = ({ slotsByCheckout }: Sample): number =>
  [...slotsByCheckout.values()].reduce((sum, slots) => sum + slots, 0);

export function columnsOf(history: readonly Sample[], columnFor: (samples: readonly Sample[]) => Column): Column[] {
  const latest = Math.floor((history.at(-1)?.at ?? 0) / COLUMN_MILLISECONDS);
  const samplesByColumn = new Map<number, Sample[]>();
  for (const sample of history) {
    const column = Math.floor(sample.at / COLUMN_MILLISECONDS);
    samplesByColumn.set(column, [...(samplesByColumn.get(column) ?? []), sample]);
  }
  return Array.from({ length: COLUMN_COUNT }, (_, index) => {
    const samples = samplesByColumn.get(latest - COLUMN_COUNT + 1 + index);
    return samples === undefined ? { tip: '', segments: [] } : columnFor(samples);
  });
}

export function busiestOf(samples: readonly Sample[], measure: (sample: Sample) => number): Sample {
  return samples.reduce((most, sample) => (measure(sample) > measure(most) ? sample : most));
}
