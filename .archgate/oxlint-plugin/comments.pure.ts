import { stepCode, stepTemplate } from './code-steps.pure.ts';
import { frame, top } from './comment-scan.pure.ts';
import type { Comment, Frame, Scan } from './comment-scan.types.ts';
import { stepChildren, stepTag } from './jsx-steps.pure.ts';

export const JSX_FILE = /\.[jt]sx$/;

function shebangEnd(src: string): number {
  if (!src.startsWith('#!')) return 0;
  const end = src.indexOf('\n');
  return end < 0 ? src.length : end;
}

const STEP: Record<Frame['mode'], (s: Scan) => void> = {
  code: stepCode,
  template: stepTemplate,
  tag: stepTag,
  children: stepChildren,
};

export function commentsIn(src: string, path: string): Comment[] {
  const s: Scan = {
    src,
    i: shebangEnd(src),
    jsx: JSX_FILE.test(path),
    valueBefore: false,
    comments: [],
    stack: [frame('code', false)],
  };
  while (s.i < src.length) STEP[top(s).mode](s);
  return s.comments;
}

export function blankComments(src: string, comments: readonly Comment[]): string {
  const chars = src.split('');
  const ranges: [number, number][] = [[0, shebangEnd(src)], ...comments.map((c): [number, number] => [c.start, c.end])];
  for (const [start, end] of ranges) {
    for (let i = start; i < end; i++) if (chars[i] !== '\n') chars[i] = ' ';
  }
  return chars.join('');
}

export const lineOf = (src: string, offset: number) => src.slice(0, offset).split('\n').length;
