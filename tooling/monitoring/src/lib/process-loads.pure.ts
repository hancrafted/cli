import { checkoutNameOf } from './checkout-name.pure.ts';
import type { CheckoutLoad } from './monitor.types.ts';

const PROCESS_LINE = /^\s*([\d.]+)\s+(.+)$/;
const GATE_TOOL = /vitest|oxlint|oxfmt|tsc|fallow|knip|archgate|stryker|packages\/cli\/src\/main\.ts/;
const CHECKOUT = /(\/[^\s:]+?)\/(?:node_modules|packages|scripts)\//;

function loadOf(line: string): CheckoutLoad[] {
  const [, percent, command] = PROCESS_LINE.exec(line) ?? [];
  if (command === undefined || !GATE_TOOL.test(command)) return [];
  const folder = CHECKOUT.exec(command)?.[1];
  return folder === undefined ? [] : [{ checkout: checkoutNameOf(folder), processes: 1, cores: Number(percent) / 100 }];
}

export function processLoadsOf(processList: string): CheckoutLoad[] {
  const byCheckout = new Map<string, CheckoutLoad>();
  for (const { checkout, cores } of processList.split('\n').flatMap(loadOf)) {
    const sum = byCheckout.get(checkout) ?? { checkout, processes: 0, cores: 0 };
    byCheckout.set(checkout, { checkout, processes: sum.processes + 1, cores: sum.cores + cores });
  }
  return [...byCheckout.values()].sort((left, right) => right.cores - left.cores);
}
