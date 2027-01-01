import type { Pack } from '../catalog/catalog.types.ts';
import { describeUnchosen, describeUnreadable } from './report.pure.ts';
import { packsOfFiles, retiredAdrFiles } from './retire.pure.ts';
import type { Desired, Observed, OpenChoice, ProjectConfig } from './sync.types.ts';

export const openChoiceOf = (
  { packs: recorded }: ProjectConfig,
  packs: readonly Pack[],
  selected: readonly Pack[],
): OpenChoice => ({
  requested: selected.filter((pack) => pack.optional).map((pack) => pack.id),
  unchosen: recorded === undefined ? packs.filter((pack) => !selected.includes(pack)) : [],
});

export function refusalsOf(observed: Observed, { retire }: Desired, choice: OpenChoice): string[] {
  if (observed.unreadable.length > 0) return observed.unreadable.map(describeUnreadable);
  const installed = packsOfFiles(choice.unchosen, retiredAdrFiles(observed.adrFolder, retire));
  return installed.length === 0 ? [] : [describeUnchosen(installed, choice.requested)];
}
