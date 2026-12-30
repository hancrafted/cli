import type { CpuTimes } from '@hancrafted/kernel';
import type { ColourByCheckout, Holder, Sample } from './monitor.types.ts';

export const HISTORY_MILLISECONDS = 600_000;
const COLOUR_COUNT = 8;

export function busyCoresBetween(before: readonly CpuTimes[], after: readonly CpuTimes[]): number {
  const deltas = after.map((now, index) => ({
    idle: now.idle - (before[index]?.idle ?? 0),
    busy: now.busy - (before[index]?.busy ?? 0),
  }));
  const busy = deltas.reduce((sum, delta) => sum + delta.busy, 0);
  const total = deltas.reduce((sum, delta) => sum + delta.busy + delta.idle, 0);
  return total > 0 ? (busy / total) * after.length : 0;
}

export function slotsByCheckoutOf(holders: readonly Holder[]): Map<string, number> {
  const slots = new Map<string, number>();
  for (const { checkout, slots: held } of holders) slots.set(checkout, (slots.get(checkout) ?? 0) + held);
  return slots;
}

export function historyWith(history: readonly Sample[], sample: Sample): Sample[] {
  return [...history, sample].filter(({ at }) => sample.at - at < HISTORY_MILLISECONDS);
}

export function coloursFor(previous: ColourByCheckout, history: readonly Sample[]): ColourByCheckout {
  const shown = new Set(history.flatMap((sample) => [...sample.slotsByCheckout.keys()]));
  const colours = new Map([...previous].filter(([checkout]) => shown.has(checkout)));
  for (const checkout of shown) {
    if (colours.has(checkout)) continue;
    const used = new Set(colours.values());
    const free = Array.from({ length: COLOUR_COUNT }, (_, index) => index).find((index) => !used.has(index));
    if (free !== undefined) colours.set(checkout, free);
  }
  return colours;
}
