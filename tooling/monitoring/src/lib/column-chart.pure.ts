import { escaped } from './markup.pure.ts';
import type { Column } from './monitor.types.ts';

interface ChartOptions {
  readonly label: string;
  readonly maximum: number;
}

function columnMarkup({ tip, segments }: Column, maximum: number): string {
  const bars = segments
    .filter(({ value }) => value > 0)
    .map(({ colour, value }) => `<i class="${colour}" style="height:${((value / maximum) * 100).toFixed(1)}%"></i>`);
  return `<div class="column"${tip === '' ? '' : ` data-tip="${escaped(tip)}"`}>${bars.join('')}</div>`;
}

export function columnChart(columns: readonly Column[], { label, maximum }: ChartOptions): string {
  return [
    `<div class="chart" role="img" aria-label="${escaped(label)}">`,
    `<div class="scale"><span>${maximum}</span><span>${maximum / 2}</span><span>0</span></div>`,
    `<div class="plot">${columns.map((column) => columnMarkup(column, maximum)).join('')}</div>`,
    '<div class="span"><span>10 min ago</span><span>now</span></div></div>',
  ].join('');
}
