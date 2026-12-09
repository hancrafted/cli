interface Context {
  readonly config?: { readonly text?: unknown };
}

const lastNonBlankLine = (output: string): string | undefined =>
  output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .at(-1);

const needs = { pass: false, score: 0, reason: 'the assertion needs config.text, the text the last line must contain' };

export default function grade(output: string, context: Context) {
  const text = context.config?.text;
  if (typeof text !== 'string' || text === '') return needs;
  const last = lastNonBlankLine(output) ?? '';
  const pass = last.includes(text);
  const reason = pass ? `last line contains "${text}"` : `last line is ${JSON.stringify(last)}, not "${text}"`;
  return { pass, score: pass ? 1 : 0, reason };
}
