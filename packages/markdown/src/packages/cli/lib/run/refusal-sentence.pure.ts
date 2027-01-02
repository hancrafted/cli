import { END_MARKER, START_MARKER } from '../../../indexes-harness/lib/region/markers.pure.ts';
import type { IndexFinding, IndexRefusal, IndexRefusalCode, IndexResult } from '../../../response-contract/index.ts';
import { DEFAULT_CONFIG, DEFAULT_ROOT, PROGRAM } from '../argv/usage.pure.ts';

const ADD_MARKERS = `add the lines ${START_MARKER} and ${END_MARKER}, in that order, where the list belongs, each alone and unindented on its line, outside any code fence or list`;

const CAUSES: Readonly<Record<IndexRefusalCode, string>> = {
  INDEXES__FOLDER_MISSING: 'this folder does not exist; create it or take it out of markdown.indexes.folders',
  INDEXES__FOLDER_UNREADABLE: 'the folder that holds it cannot be read',
  INDEXES__NOT_A_FOLDER: 'is not a folder',
  INDEXES__NOT_A_FILE: 'is not a file',
  INDEXES__CASE_MISMATCH: 'differs only in case from a name that exists; rename one of the two to match',
  INDEXES__SYMLINK: 'is a symlink, and an index is never written through one',
  INDEXES__NOT_UTF8: 'cannot be read as UTF-8 text',
  INDEXES__FRONTMATTER_UNCLOSED: 'its frontmatter is never closed',
  INDEXES__FRONTMATTER_UNREADABLE: 'its frontmatter cannot be read',
  INDEXES__MARKERS_MISSING: `has no index markers; ${ADD_MARKERS}`,
  INDEXES__MARKERS_BROKEN: `does not hold one start marker and then one end marker; ${ADD_MARKERS}, and remove any other`,
  INDEXES__TEXT_LINE_BREAK: 'holds a line break, and an entry is one line',
  INDEXES__TEXT_BRACKET: 'holds an unbalanced square bracket, which would break the list',
  INDEXES__TEXT_MARKER: 'holds an index marker, which may stand only around the list',
  INDEXES__TEXT_UNUSABLE: 'is not text; put it in quotes',
  INDEXES__LINK_BROKEN: 'breaks the link when used as link text',
  INDEXES__CHANGED: 'changed since it was read; run the command again',
  INDEXES__WRITE_FAILED: 'could not be written',
};

const ABOUT_A_TEXT = /^INDEXES__(TEXT|LINK)_/;

function subjectOf({ path, refusal, field }: IndexRefusal): string {
  const what = field ?? (ABOUT_A_TEXT.test(refusal) ? 'name on disk' : undefined);
  return what === undefined ? path : `${path}: ${what}`;
}

export function refusalSentences({ written, refused }: IndexResult): string {
  if (refused.length === 0) return '';
  const lines = refused.map((one) => `${PROGRAM} index: ${subjectOf(one)}: ${CAUSES[one.refusal]}`);
  const untouched = written.length === 0 ? [`${PROGRAM} index: no file was written`] : [];
  return [...lines, ...untouched, ''].join('\n');
}

const SHELL_SAFE = /^[\w./-]+$/;

const quoted = (value: string): string => (SHELL_SAFE.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);

// decision: ARCH-019 §5
function placesOf(root: string, config: string): string {
  const named = ` --config ${quoted(config)}`;
  if (root !== DEFAULT_ROOT) return ` --root ${quoted(root)}${named}`;
  return config === DEFAULT_CONFIG ? '' : named;
}

function findingLines(finding: IndexFinding): readonly string[] {
  if (finding.state === 'refused') {
    return finding.refused.map((one) => `its index cannot be built: ${subjectOf(one)}: ${CAUSES[one.refusal]}`);
  }
  return [
    finding.state === 'missing' ? 'its index.md is missing' : 'the list in its index.md does not match its documents',
  ];
}

export function findingSentences(
  findings: readonly IndexFinding[],
  { root, config }: { readonly root: string; readonly config: string },
): string {
  if (findings.length === 0) return '';
  const says = `${PROGRAM} check:`;
  const lines = findings.flatMap((finding) =>
    findingLines(finding).map((line) => `${says} ${finding.folder}: ${line}`),
  );
  const first = findings.some(({ state }) => state === 'refused') ? 'fix what cannot be built, then ' : '';
  const command = `${PROGRAM} index${placesOf(root, config)}`;
  return [...lines, `${says} to update the lists, ${first}run: ${command}`, ''].join('\n');
}
