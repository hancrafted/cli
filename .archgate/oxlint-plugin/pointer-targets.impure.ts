import type { Comment } from './comment-scan.types.ts';
import { commentsIn, lineOf } from './comments.pure.ts';
import { decisionHas, githubSlugs } from './markdown-anchors.pure.ts';
import type { CodeRule, SourceFile } from './plugin.types.ts';
import { namesIn, readRepositoryFile } from './repository.impure.ts';

// decision: HCODE-004 §1
const POINTER = /^\s*(decision|spec|evidence|debt):\s*([\s\S]*?)\s*$/;
const ADR_FOLDER = '.archgate/adrs';
const URL = /^[a-z][a-z0-9+.-]*:\/\//i;
const ADR_SECTION = /^([A-Z][A-Z0-9]*-\d{3}) §(\d+)(?:\.(\d+))?$/;
const DECISION_RECORD = /^(?:[^\s#]+\/)?decision-records\/[^\s#]+\.md$/;
const SPEC = /^([^\s#]+\.md)#([a-z0-9_-]+)$/;
const REPOSITORY_PATH = /^[^\s#]+$/;

type TargetCheck = (root: string, target: string) => string | null;

const missingFile = (root: string, path: string): string | null =>
  readRepositoryFile(root, path) === undefined ? `${path} does not exist` : null;

function adrSectionProblem(root: string, [, id, section, item]: RegExpExecArray): string | null {
  const adr = namesIn(root, ADR_FOLDER).find((name) => name.startsWith(`${id}-`) && name.endsWith('.md'));
  if (adr === undefined) return `no ADR ${id} under ${ADR_FOLDER}/`;
  const text = readRepositoryFile(root, `${ADR_FOLDER}/${adr}`) ?? '';
  const found = decisionHas(text, Number(section), item === undefined ? null : Number(item));
  return found ? null : `${id} has no Decision §${item === undefined ? section : `${section}.${item}`}`;
}

const decisionProblem: TargetCheck = (root, target) => {
  if (DECISION_RECORD.test(target)) return missingFile(root, target);
  const section = ADR_SECTION.exec(target);
  if (section !== null) return adrSectionProblem(root, section);
  return 'decision: takes `<ADR-ID> §<n>[.<m>]` or the path of a record in a folder `decision-records/`';
};

const specProblem: TargetCheck = (root, target) => {
  const [, path, slug] = SPEC.exec(target) ?? [];
  if (path === undefined) return 'spec: takes `<repo path>.md#<heading-slug>`';
  const text = readRepositoryFile(root, path);
  if (text === undefined) return `${path} does not exist`;
  return githubSlugs(text).has(slug) ? null : `${path} has no heading #${slug}`;
};

const pathProblem =
  (label: string): TargetCheck =>
  (root, target) =>
    REPOSITORY_PATH.test(target) ? missingFile(root, target) : `${label}: takes one repo-relative path`;

const TARGET_CHECKS: Readonly<Record<string, TargetCheck>> = {
  decision: decisionProblem,
  spec: specProblem,
  evidence: pathProblem('evidence'),
  debt: pathProblem('debt'),
};

// decision: HCODE-004 §2.3
// decision: HCODE-004 §2.4
function placeProblem(text: string, { start, end }: Comment): string | null {
  const before = text.slice(text.lastIndexOf('\n', start - 1) + 1, start);
  if (before.trim() !== '') return 'a pointer stands alone on the line above the code it explains, never behind code';
  const [rest, next = ''] = text.slice(end).split('\n', 2);
  if (rest.trim() !== '') return 'a pointer stands alone on its line';
  return next.trim() === '' ? 'a pointer sits directly above the code it explains, with no blank line under it' : null;
}

function targetProblem(root: string, label: string, target: string): string | null {
  if (!URL.test(target)) return TARGET_CHECKS[label](root, target);
  const home = label === 'debt' ? 'debt' : 'evidence';
  return `${target} is an external URL; record it in a repo file and point at it with ${home}:`;
}

function pointerProblem({ root, text }: SourceFile, comment: Comment): string | null {
  const [, label, target] = POINTER.exec(comment.body) ?? [];
  if (label === undefined) return null;
  return targetProblem(root, label, target) ?? placeProblem(text, comment);
}

export const pointerTargets: CodeRule = {
  covers: () => true,
  check(file) {
    return commentsIn(file.text, file.path).flatMap((comment) => {
      const problem = pointerProblem(file, comment);
      if (problem === null) return [];
      const message = `Pointer marker: ${problem}; repoint it or remove it (HCODE-004 [pointer-targets]).`;
      return [{ line: lineOf(file.text, comment.start), message }];
    });
  },
};
