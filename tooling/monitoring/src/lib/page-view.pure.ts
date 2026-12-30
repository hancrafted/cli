import { columnChart } from './column-chart.pure.ts';
import { busiestOf, columnsOf, heldIn } from './history-columns.pure.ts';
import { duration, escaped, table } from './markup.pure.ts';
import type { ColourByCheckout, Column, Holder, MonitorState, Sample, TimeOf } from './monitor.types.ts';

interface Measure {
  readonly measure: (sample: Sample) => number;
  readonly unit: string;
  readonly timeOf: TimeOf;
}

const colourOf = (colours: ColourByCheckout, checkout: string): string => `series-${colours.get(checkout) ?? 'other'}`;

function named(colours: ColourByCheckout, checkout: string): string {
  return `<span class="name"><i class="${colourOf(colours, checkout)}"></i>${escaped(checkout)}</span>`;
}

const heldBy = (holders: readonly Holder[]): number => holders.reduce((sum, { slots }) => sum + slots, 0);

function slotBar({ holders, size, colours }: MonitorState): string {
  const held = holders.flatMap(({ checkout, step, slots }) =>
    Array.from({ length: slots }, () => {
      const tip = escaped(`${checkout}\n${step}`);
      return `<div class="slot ${colourOf(colours, checkout)}" data-tip="${tip}"></div>`;
    }),
  );
  const { capacity, pushReserve } = size ?? { capacity: held.length, pushReserve: 0 };
  const free = Array.from({ length: Math.max(capacity - held.length, 0) }, (_, index) => {
    const reserved = held.length + index >= capacity - pushReserve;
    const tip = reserved ? 'Kept free for verify push' : 'Free';
    return `<div class="slot ${reserved ? 'reserved' : 'free'}" data-tip="${tip}"></div>`;
  });
  return `<div class="slots" role="img" aria-label="${held.length} of ${capacity} slots held">${[...held, ...free].join('')}</div>`;
}

function tile(value: string, unit: string, label: string): string {
  return `<div class="tile"><p class="label">${label}</p><p class="value">${value}<small>${unit}</small></p></div>`;
}

function summary(state: MonitorState): string {
  const { size, cores, holders, waiters, history } = state;
  const busy = history.at(-1)?.busyCores ?? 0;
  return [
    tile(String(heldBy(holders)), size === undefined ? '' : ` / ${size.capacity}`, 'Slots held'),
    tile(String(waiters.length), '', 'Steps waiting'),
    tile(busy.toFixed(1), ` / ${cores}`, 'Cores busy'),
  ].join('');
}

function holderTable({ holders, colours }: MonitorState): string {
  if (holders.length === 0) return '<p class="empty">No step holds a slot.</p>';
  const rows = holders.map(({ checkout, step, slots, heldMilliseconds }) => [
    `${named(colours, checkout)}<span class="step">${escaped(step)}</span>`,
    String(slots),
    duration(heldMilliseconds),
  ]);
  return table(['Checkout and step', 'Slots', 'Held for'], rows);
}

function waiterTable({ waiters, colours }: MonitorState): string {
  if (waiters.length === 0) return '<p class="empty">The queue is empty.</p>';
  const rows = waiters.map(({ checkout, step, minimum, maximum, priority, waitedMilliseconds }) => [
    `${named(colours, checkout)}<span class="step">${escaped(step)}</span>`,
    minimum === maximum ? String(minimum) : `${minimum} to ${maximum}`,
    escaped(priority),
    duration(waitedMilliseconds),
  ]);
  return table(['Checkout and step', 'Wants', 'Priority', 'Waiting for'], rows);
}

function loadTable({ loads, holders, colours }: MonitorState): string {
  if (loads.length === 0) return '<p class="empty">No gate tool is running.</p>';
  const holding = new Set(holders.map(({ checkout }) => checkout));
  const rows = loads.map(({ checkout, processes, cores }) => [
    named(colours, checkout),
    String(processes),
    cores.toFixed(1),
    holding.has(checkout) ? 'Yes' : '<span class="flag">No</span>',
  ]);
  return table(['Checkout', 'Processes', 'Cores used', 'Holds slots'], rows);
}

function heldColumn(colours: ColourByCheckout, timeOf: TimeOf): (samples: readonly Sample[]) => Column {
  return (samples) => {
    const busiest = busiestOf(samples, heldIn);
    const held = [...busiest.slotsByCheckout].sort(([left], [right]) => left.localeCompare(right));
    const lines = held.map(([checkout, slots]) => `${slots}  ${checkout}`);
    const tip = [`${timeOf(busiest.at)}  ${heldIn(busiest)} held`, ...lines].join('\n');
    return { tip, segments: held.map(([checkout, value]) => ({ colour: colourOf(colours, checkout), value })) };
  };
}

function measureColumns(history: readonly Sample[], { measure, unit, timeOf }: Measure): Column[] {
  return columnsOf(history, (samples) => {
    const busiest = busiestOf(samples, measure);
    const value = measure(busiest);
    const shown = Number.isInteger(value) ? String(value) : value.toFixed(1);
    return { tip: `${timeOf(busiest.at)}  ${shown} ${unit}`, segments: [{ colour: 'neutral', value }] };
  });
}

function heldChart({ history, size, colours }: MonitorState, timeOf: TimeOf): string {
  const maximum = Math.max(size?.capacity ?? 0, 2, ...history.map(heldIn));
  const names = [...new Set(history.flatMap(({ slotsByCheckout }) => [...slotsByCheckout.keys()]))].sort();
  const legend = names.map((checkout) => named(colours, checkout)).join('');
  const label = 'Slots held by each checkout in the last 10 minutes';
  return `<div class="legend">${legend}</div>${columnChart(columnsOf(history, heldColumn(colours, timeOf)), { label, maximum })}`;
}

function busyChart({ history, cores }: MonitorState, timeOf: TimeOf): string {
  const columns = measureColumns(history, { measure: ({ busyCores }) => busyCores, unit: 'cores busy', timeOf });
  return columnChart(columns, { label: 'Busy cores in the last 10 minutes', maximum: cores });
}

function queueChart({ history }: MonitorState, timeOf: TimeOf): string {
  const longest = Math.max(4, ...history.map(({ waiting }) => waiting));
  const columns = measureColumns(history, { measure: ({ waiting }) => waiting, unit: 'waiting', timeOf });
  return columnChart(columns, { label: 'Steps waiting in the last 10 minutes', maximum: longest + (longest % 2) });
}

export function viewOf(state: MonitorState, timeOf: TimeOf): Readonly<Record<string, string>> {
  const notice = 'The size of the pool is unknown: <code>hancrafted slot</code> says that it is off here.';
  return {
    updated: timeOf(state.at),
    notice: state.size === undefined ? notice : '',
    summary: summary(state),
    slots: slotBar(state),
    holders: holderTable(state),
    waiters: waiterTable(state),
    held: heldChart(state, timeOf),
    busy: busyChart(state, timeOf),
    queue: queueChart(state, timeOf),
    loads: loadTable(state),
  };
}
