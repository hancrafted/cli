import { withoutTextsOfManyLines } from './literal-texts.pure.ts';
import type { CodeRule, Finding } from './plugin.types.ts';
import { TEST_FILE } from './test-file.pure.ts';

const PROVENANCE = '(HTEST-002 [test-body-aaa])';
// decision: HTEST-002 §2.1
const MARKERS = ['ARRANGE', 'ACT', 'ASSERT'];
const TEST_START = /^\s*(?:it|test)(?:\.\w+)*(?:\([\s\S]*?\))?\s*\(/;
const BLOCK_START = /^\s*describe(?:\.\w+)*\(/;
const MARKER_LINE = /^\s*\/\/\s*(arrange|act|assert)\b(.*)$/i;
const SECOND_MARKER = /\b(?:arrange|act|assert)\b/i;

interface Body {
  readonly line: number;
  readonly markers: string[];
  readonly malformed: string[];
}

function readMarker(body: Body, text: string): void {
  const [, word, rest] = MARKER_LINE.exec(text) ?? [];
  if (word === undefined) return;
  if (word !== word.toUpperCase() || SECOND_MARKER.test(rest)) body.malformed.push(text.trim());
  else body.markers.push(word);
}

function testBodies(source: string): readonly Body[] {
  const bodies: Body[] = [];
  let current: Body | undefined;
  for (const [index, text] of source.split('\n').entries()) {
    if (TEST_START.test(text)) {
      current = { line: index + 1, markers: [], malformed: [] };
      bodies.push(current);
    } else if (BLOCK_START.test(text)) current = undefined;
    else if (current !== undefined) readMarker(current, text);
  }
  return bodies;
}

function problemsIn({ markers, malformed }: Body): readonly string[] {
  if (malformed.length > 0) {
    return malformed.map((comment) => `Marker comment '${comment}' must be exactly one uppercase marker on its own`);
  }
  if (markers.join() === MARKERS.join()) return [];
  const has = markers.length === 0 ? 'has no ARRANGE, ACT or ASSERT markers' : `carries ${markers.join(', ')}`;
  return [`Test body ${has} — it needs // ARRANGE, // ACT, // ASSERT exactly once each, in that order`];
}

export const markedBodies: CodeRule = {
  covers: ({ path }) => TEST_FILE.test(path),
  check({ text }, program) {
    return testBodies(withoutTextsOfManyLines(text, program)).flatMap((body): readonly Finding[] =>
      problemsIn(body).map((problem) => ({ line: body.line, message: `${problem} ${PROVENANCE}.` })),
    );
  },
};
