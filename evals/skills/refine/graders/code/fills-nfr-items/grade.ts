import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { auditNfrItems, type NfrItemsAudit, nfrItemsOf } from '../../lib/nfr-items.pure.ts';

const NO_FILES = 'the run left no metadata with files to read';
const NO_SPEC = 'the run wrote no spec.md';
const NEEDS_ITEMS = 'the assertion needs config.items, the NFR item labels that spec.md must fill';

function specVerdict(items: readonly string[], audit: NfrItemsAudit | undefined): Verdict {
  if (audit === undefined) return verdict(false, NO_SPEC);
  if (audit.missing.length > 0)
    return verdict(
      false,
      `${audit.path} removes or relabels ${audit.missing.join(', ')}, so its position cannot be read`,
    );
  const unfilled = [...audit.empty, ...audit.placeholders];
  return unfilled.length === 0
    ? verdict(true, `${audit.path} fills ${items.join(', ')}`)
    : verdict(false, `${audit.path} leaves ${unfilled.join(', ')} unfilled`);
}

const grade: Grader = (_output, { config, metadata }) => {
  const items = nfrItemsOf(config);
  const files = metadata?.files;

  const audit = files === undefined || items === undefined ? undefined : auditNfrItems(files, items);

  if (items === undefined) return verdict(false, NEEDS_ITEMS);
  if (files === undefined) return verdict(false, NO_FILES);
  return specVerdict(items, audit);
};

export default grade;
