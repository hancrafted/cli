import type { GradeResult, RunEvidence } from './types.ts';

type CodeGrader = (evidence: RunEvidence) => GradeResult;

const verdict = (pass: boolean, reason: string) => ({ pass, reason });

export const outputContains =
  (text: string): CodeGrader =>
  ({ output }) =>
    verdict(
      output.includes(text),
      output.includes(text) ? `output contains "${text}"` : `output does not contain "${text}"`,
    );

export const outputLacks =
  (text: string): CodeGrader =>
  ({ output }) =>
    verdict(!output.includes(text), output.includes(text) ? `output contains "${text}"` : `output has no "${text}"`);

export const outputMatches =
  (pattern: RegExp): CodeGrader =>
  ({ output }) =>
    verdict(
      pattern.test(output),
      pattern.test(output) ? `output matches ${pattern}` : `output does not match ${pattern}`,
    );

export const lastLineContains =
  (text: string): CodeGrader =>
  ({ output }) => {
    const last = output
      .split('\n')
      .filter((line) => line.trim() !== '')
      .at(-1);
    const pass = last?.includes(text) ?? false;
    return verdict(
      pass,
      pass ? `last line contains "${text}"` : `last line is ${JSON.stringify(last ?? '')}, not "${text}"`,
    );
  };

export const fileMatches =
  (pathPattern: RegExp, contentPattern: RegExp): CodeGrader =>
  ({ files }) => {
    const paths = Object.keys(files).filter((file) => pathPattern.test(file));
    const hit = paths.find((file) => contentPattern.test(files[file]));
    if (hit !== undefined) return verdict(true, `${hit} matches ${contentPattern}`);
    return verdict(
      false,
      paths.length === 0 ? `no file matches ${pathPattern}` : `${paths.join(', ')} do not match ${contentPattern}`,
    );
  };

export const toolCallMatches =
  (name: string, predicate: (input: unknown) => boolean): CodeGrader =>
  ({ toolCalls, toolCallsObserved, cli }) => {
    if (toolCallsObserved === false) {
      return { pass: true, skipped: true, reason: `tool calls are not observable on ${cli}` };
    }
    const calls = toolCalls.filter((call) => call.name === name);
    const pass = calls.some((call) => predicate(call.input));
    return verdict(pass, pass ? `a ${name} call matches` : `${calls.length} ${name} call(s), none matches`);
  };
