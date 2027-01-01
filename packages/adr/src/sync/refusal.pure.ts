import type { Pack } from '../catalog/catalog.types.ts';
import { describeUnchosen, describeUnreadable } from './report.pure.ts';
import { packsOfFiles, retiredAdrFiles } from './retire.pure.ts';
import type { Desired, Observed, ProjectConfig } from './sync.types.ts';

export const packsWithoutChoice = (
  { packs: recorded }: ProjectConfig,
  packs: readonly Pack[],
  selected: readonly Pack[],
): Pack[] => (recorded === undefined ? packs.filter((pack) => !selected.includes(pack)) : []);

export function refusalsOf(observed: Observed, { retire }: Desired, withoutChoice: readonly Pack[]): string[] {
  if (observed.unreadable.length > 0) return observed.unreadable.map(describeUnreadable);
  const installed = packsOfFiles(withoutChoice, retiredAdrFiles(observed.adrFolder, retire));
  return installed.length === 0 ? [] : [describeUnchosen(installed)];
}
