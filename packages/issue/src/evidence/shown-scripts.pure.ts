import type { MachineNames } from '@hancrafted/kernel';
import { publicText } from '../text/public-text.pure.ts';
import type { OfferedMove } from './move.types.ts';

export function shownAsTheyRan(offered: OfferedMove | undefined, names: MachineNames): boolean {
  const { check, gone } = offered?.finding.evidence ?? {};
  const scripts = [check !== undefined && 'script' in check ? check.script : '', gone?.script ?? ''];
  return scripts.every((script) => publicText(script, { names, as: 'lines', most: Infinity }) === script.trimEnd());
}
