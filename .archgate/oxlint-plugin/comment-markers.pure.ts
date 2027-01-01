import type { Comment } from './comment-scan.types.ts';

// decision: HCODE-003 §4.2
export const MARKER_REGISTRY = [
  '// ARRANGE',
  '// ACT',
  '// ASSERT',
  '// @ts-expect-error',
  '{/* @ts-expect-error */}',
  '/// <reference … />',
  '// <label>: <target>',
  '/* <label>: <target> */',
];

const AAA_MARKERS = ['ARRANGE', 'ACT', 'ASSERT'];
const TS_EXPECT_ERROR = '@ts-expect-error';
const REFERENCE_BARE = /^\/ <reference (?:path|types|lib|no-default-lib)="[^"]*" \/>$/;
const REFERENCE_OPEN = /^\/ <reference\b/;
const SUPPRESSION_DIRECTIVE =
  /^\s*(?:(?:eslint|oxlint)-(?:disable|enable)|fallow-(?:ignore-(?:next-line|file|start|end)|override-threshold-next-line))\b/;
const POINTER_OPEN = /^\s*(?:decision|spec|evidence|debt):/;

type Verdict = 'bare' | 'trailing';

function lineMarkerVerdict(comment: Comment): Verdict | null {
  const body = comment.body.trim();
  if (AAA_MARKERS.includes(body)) return 'bare';
  if (AAA_MARKERS.some((marker) => new RegExp(`^${marker}\\b`).test(body))) return 'trailing';
  if (!REFERENCE_OPEN.test(comment.body)) return null;
  return REFERENCE_BARE.test(body) ? 'bare' : 'trailing';
}

function tsExpectVerdict(body: string): Verdict | null {
  if (body === TS_EXPECT_ERROR) return 'bare';
  return body.startsWith(TS_EXPECT_ERROR) ? 'trailing' : null;
}

export function markerVerdict(comment: Comment, jsxSlot: boolean): Verdict | null {
  const body = comment.body.trim();
  if (comment.block) return jsxSlot ? tsExpectVerdict(body) : null;
  return lineMarkerVerdict(comment) ?? tsExpectVerdict(body);
}

export const isJudgedElsewhere = (comment: Comment): boolean =>
  SUPPRESSION_DIRECTIVE.test(comment.body) || POINTER_OPEN.test(comment.body);
