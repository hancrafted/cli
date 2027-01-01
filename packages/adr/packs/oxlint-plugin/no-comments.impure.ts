import { isJudgedElsewhere, markerVerdict } from './comment-markers.pure.ts';
import type { Comment } from './comment-scan.types.ts';
import { blankComments, commentsIn, JSX_FILE, lineOf } from './comments.pure.ts';
import { isGenerated } from './governed-files.pure.ts';
import { registryProblem } from './marker-registry.impure.ts';
import { matchesAny } from './path-patterns.pure.ts';
import type { CodeRule } from './plugin.types.ts';

// decision: HCODE-003 §1.1
// decision: HCODE-003 §1.2
// decision: HCODE-003 §3
// decision: HCODE-003 §4.1
const PROVENANCE = '(HCODE-003 [no-comments])';
const LADDER = 'Ladder: HCODE-003 §2; names: HCODE-005.';
const EMPTY_CATCH_RE = /\bcatch\s*(?:\([^()]*\))?\s*\{$/;
const BLANK_LINE_RE = /^[ \t]*\r?\n[ \t]*\r?\n/;
const DIRECTIVE_PROLOGUE_RE = /^(?:(['"])use (?:client|server)\1;?\s*)*$/;

const HELP = {
  exportDoc: [
    'Exported declaration JSDoc',
    'Move the contract into the type and a test named for it, then delete the comment. A library entry point that needs API docs is listed in the setting "publicApiFiles" of the hancrafted plugin in .oxlintrc.json.',
  ],
  localDoc: [
    'Non-exported declaration JSDoc',
    'Delete it if it restates the code; otherwise rename so the name says it, or add a pointer marker (HCODE-004).',
  ],
  body: [
    'In-body comment',
    'Extract a named constant or function that says it, or add a pointer marker on the line above (HCODE-004). The narrative of a change goes to the commit body.',
  ],
  header: [
    'File header comment',
    'Delete it, or turn each cited reason into a pointer marker above the first statement (HCODE-004); a module says what it is through its name.',
  ],
  trailing: [
    'Marker with trailing text',
    'Strip the text after the marker and move it down the ladder; in a test the text goes into the it name.',
  ],
  jsx: ['JSX comment', 'Delete it, or extract a component named for it.'],
  catch: ['Comment in an empty catch', 'Remove the try if nothing throws, or handle the error explicitly, test first.'],
} as const;

type Position = keyof typeof HELP;

interface Source {
  src: string;
  code: string;
  jsx: boolean;
}

interface Edges {
  before: string;
  after: string;
}

function bracedPosition(file: Source, comment: Comment, edges: Edges): Position | null {
  if (!edges.after.startsWith('}')) return null;
  if (file.jsx && comment.block && edges.before.endsWith('{')) return 'jsx';
  return EMPTY_CATCH_RE.test(edges.before) ? 'catch' : null;
}

function docPosition(file: Source, comment: Comment, after: string): Position | null {
  const doc = comment.block && comment.body.startsWith('*');
  if (!doc || BLANK_LINE_RE.test(file.src.slice(comment.end))) return null;
  return after.startsWith('export') ? 'exportDoc' : 'localDoc';
}

function scriptPosition(file: Source, comment: Comment): Position {
  const edges = {
    before: file.code.slice(0, comment.start).trimEnd(),
    after: file.code.slice(comment.end).trimStart(),
  };
  const found = bracedPosition(file, comment, edges) ?? docPosition(file, comment, edges.after);
  if (found !== null) return found;
  return DIRECTIVE_PROLOGUE_RE.test(edges.before) ? 'header' : 'body';
}

const positionMessage = (position: Position) => `${HELP[position][0]}: ${HELP[position][1]} ${LADDER} ${PROVENANCE}`;

function scriptFinding(file: Source, comment: Comment, jsdoc: boolean): string | null {
  if (isJudgedElsewhere(comment)) return null;
  const jsxSlot = file.jsx && file.code.slice(0, comment.start).trimEnd().endsWith('{');
  const marker = markerVerdict(comment, jsxSlot);
  if (marker !== null) return marker === 'bare' ? null : positionMessage('trailing');
  const position = scriptPosition(file, comment);
  return position === 'exportDoc' && jsdoc ? null : positionMessage(position);
}

export const noComments: CodeRule = {
  covers: ({ path }) => !isGenerated(path),
  check({ root, path, text, settings }) {
    const comments = commentsIn(text, path);
    const source: Source = { src: text, code: blankComments(text, comments), jsx: JSX_FILE.test(path) };
    const publicApi = matchesAny(path, settings.publicApiFiles);
    const registry = registryProblem(root);
    const findings = comments.flatMap((comment) => {
      const message = scriptFinding(source, comment, publicApi);
      return message === null ? [] : [{ line: lineOf(text, comment.start), message }];
    });
    return registry === undefined ? findings : [{ line: 1, message: registry }, ...findings];
  },
};
