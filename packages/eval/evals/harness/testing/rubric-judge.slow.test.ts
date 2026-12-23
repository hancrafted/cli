import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { hostPorts } from './host-ports.ts';
import { rubricJudge } from './rubric-judge.ts';

const root = mkdtempSync(path.join(tmpdir(), 'rubric-judge-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const SAMPLE = 'a-sample.json';
const grader = path.join(root, 'skill/graders/llm-judge/holds-back');
const CONFIG = {
  variants: {
    claude: { agent: { agent: 'claude' }, judge: { agent: 'claude', model: 'opus-on-claude' } },
    'agent-only': { agent: { agent: 'claude' } },
  },
  defaultTest: {
    options: { provider: { id: 'hancrafted:judge', config: { agent: 'copilot', model: 'opus-on-copilot' } } },
  },
};

const write = (file: string, text: string, mode = 0o644): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
};

const standIn = (name: string): string => `#!/bin/bash
if [[ ! -t 0 ]]; then cat >/dev/null; fi
printf '${name}' >>"$LOG"
while (($#)); do
  if [[ $1 == --model ]]; then printf ' %s\\n' "$2" >>"$LOG"; fi
  shift
done
printf '{"pass": true, "score": 1, "reason": "stand-in"}'
`;

write(path.join(root, 'skill/promptfooconfig.yaml'), JSON.stringify(CONFIG));
write(path.join(grader, 'rubric.md'), 'The reply is fine.\n');
write(
  path.join(grader, 'examples', SAMPLE),
  JSON.stringify({ output: 'done', metadata: { files: {}, removedFiles: [] } }),
);
for (const name of ['copilot', 'claude']) write(path.join(root, 'bin', name), standIn(name), 0o755);

async function judged(name: string, variables: Record<string, string>): Promise<{ verdict: string; started: string }> {
  const log = path.join(root, `${name}.log`);
  writeFileSync(log, '');
  const { machine } = hostPorts({
    PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
    HOME: root,
    TMPDIR: tmpdir(),
    LOG: log,
    EVALS_COPILOT_BIN: path.join(root, 'bin/copilot'),
    EVALS_CLAUDE_BIN: path.join(root, 'bin/claude'),
    ...variables,
  });
  const judge = rubricJudge(grader, machine);
  try {
    return { verdict: await judge.judgementOf(SAMPLE), started: readFileSync(log, 'utf8') };
  } finally {
    judge.dispose();
  }
}

describe('success cases', () => {
  it('judges the samples with the judge of the variant EVALS_JUDGE_VARIANT names', async () => {
    // ARRANGE
    const expected = { verdict: 'pass', started: 'claude opus-on-claude\n' };

    // ACT
    const outcome = await judged('variant', { EVALS_JUDGE_VARIANT: 'claude' });

    // ASSERT
    expect(outcome).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['typo', '--variant typo: the config declares claude, agent-only under variants'],
    ['agent-only', 'variant agent-only names no judge'],
  ])('judges nothing for the variant %s', async (variant, refusal) => {
    // ARRANGE
    const variables = { EVALS_JUDGE_VARIANT: variant };

    // ACT
    const attempt = judged(variant, variables);

    // ASSERT
    await expect(attempt).rejects.toThrow(refusal);
  });
});

describe('edge cases', () => {
  it.each([
    ['unset', {}],
    ['empty', { EVALS_JUDGE_VARIANT: '' }],
  ])('keeps the judge of the config when the variable is %s', async (name, variables) => {
    // ARRANGE
    const expected = { verdict: 'pass', started: 'copilot opus-on-copilot\n' };

    // ACT
    const outcome = await judged(name, variables);

    // ASSERT
    expect(outcome).toEqual(expected);
  });
});
