import { inTreeOrder } from '../foundation/lib/tree/tree-path.pure.ts';
import { parseDocument, type Frontmatter } from '../foundation/read-corpus.ts';
import { readTarget } from '../foundation/read-target.ts';
import { readTextIn } from '../foundation/read-text.ts';
import type { IndexRefusal } from '../response-contract/index.ts';
import { folderIndex } from './lib/plan/folder-index.pure.ts';
import { indexPathOf, membersOf } from './lib/plan/folder-members.pure.ts';
import type { IndexPlan } from './lib/plan/index-plan.types.ts';
import type { IndexesConfig } from './lib/section/section.types.ts';

const DEFAULT_DESCRIPTION_SOURCE = 'index.md';

function frontmatterAt(root: string, path: string): Frontmatter {
  const found = readTextIn(root, path);
  if (found.kind === 'text') return parseDocument(found.text).frontmatter;
  return { kind: found.kind === 'absent' ? 'absent' : 'unparseable' };
}

function eachOnce(refusals: readonly IndexRefusal[]): readonly IndexRefusal[] {
  return [...new Map(refusals.map((one) => [JSON.stringify(one), one])).values()];
}

export function linkedTargets(root: string, section: IndexesConfig): readonly IndexRefusal[] {
  const targets = inTreeOrder(Object.keys(section.directories)).map((folder) => readTarget(root, indexPathOf(folder)));
  return eachOnce(
    targets.flatMap((target) =>
      target.kind === 'refused' && target.refusal === 'INDEXES__SYMLINK'
        ? [{ path: target.path, refusal: target.refusal }]
        : [],
    ),
  );
}

export function planIndexes(root: string, governed: readonly string[], section: IndexesConfig): IndexPlan {
  const named = inTreeOrder(Object.keys(section.directories));
  const descriptionSource = section.descriptionSource ?? DEFAULT_DESCRIPTION_SOURCE;

  const plans = named.map((folder) => {
    const path = indexPathOf(folder);
    return folderIndex({
      path,
      current: readTarget(root, path),
      sources: membersOf({ folder, named, descriptionSource }, governed).map((member) => ({
        ...member,
        frontmatter: frontmatterAt(root, member.path),
      })),
      entryFields: section.directories[folder]?.entryFields ?? [],
    });
  });
  return { files: plans.flatMap((plan) => plan.files), refused: eachOnce(plans.flatMap((plan) => plan.refused)) };
}
