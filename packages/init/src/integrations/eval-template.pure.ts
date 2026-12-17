import { formatJson } from '../plan/json-format.pure.ts';
import { SKILL_MARKDOWN_CONFIG, SKILL_MARKDOWN_CONFIG_PATH } from './skill-markdown-config.pure.ts';

const TEMPLATE_SKILL = 'example';

const GRADER = 'echoes-the-message';

const SUITE_FOLDER = `evals/skills/${TEMPLATE_SKILL}`;

const GRADER_FOLDER = `${SUITE_FOLDER}/graders/code/${GRADER}`;

const SKILL_MD = `---
name: ${TEMPLATE_SKILL}
description: A placeholder skill that the example eval suite installs. Use when you want to see a skill, a suite and a grader work end to end, then replace it with a skill of yours or delete it with its suite.
---

# Example

## Overview

Replies with the message it was given, so the example eval suite has something to grade.

## When to Use

- The example eval suite runs this skill.
- Not for real work: replace it with a skill of yours or delete it with its suite.

## Process

### 1. Reply

Reply with the message you were given.

_Done when:_ the reply contains the message.

## Verification

- [ ] The reply contains the message.

### 2. Learn

After a correction or a failed step, run /learnings when it is available; otherwise skip.
`;

const CONFIG = `description: the example suite, run by the stand-in agent so it needs no subscription; add a claude or copilot provider to run a real agent
providers:
  - id: hancrafted:provider
    label: fake
    config:
      agent: fake
      skill: ${TEMPLATE_SKILL}
prompts:
  - '{{message}}'
tracing:
  enabled: true
  failOnReceiverStartFailure: true
  otlp:
    http:
      enabled: true
      host: 127.0.0.1
tests: file://cases/*/*.json
`;

const CASES = formatJson([
  {
    description: 'EX01 · echo: the reply carries the message',
    vars: { message: 'say hello' },
    assert: [{ type: 'javascript', value: `file://graders/code/${GRADER}/grade.ts`, config: { text: 'say hello' } }],
    metadata: {
      id: 'EX01',
      suite: 'example',
      why: 'Shows a case, a grader and the stand-in agent working end to end.',
    },
  },
]);

const GRADE = `import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const NEEDS_TEXT = 'the assertion needs config.text, the text the reply must contain';

const grade: Grader = (output, context) => {
  const text = context.config?.text;
  if (typeof text !== 'string' || text === '') return verdict(false, NEEDS_TEXT);
  if (output.includes(text)) return verdict(true, \`the reply contains "\${text}"\`);
  return verdict(false, \`the reply does not contain "\${text}"\`);
};

export default grade;
`;

const GRADE_TEST = `import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const EXAMPLES_FOLDER = '${GRADER_FOLDER}/examples';

const example = (name: string): string => readFileSync(path.join(EXAMPLES_FOLDER, name), 'utf8');

const config = { text: 'say hello' };

describe('success cases', () => {
  describe('${GRADER}', () => {
    it('passes when the reply contains the text', () => {
      // ARRANGE
      const output = example('says-the-message.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('${GRADER}', () => {
    it('fails when the reply lacks the text, and says why', () => {
      // ARRANGE
      const output = example('says-something-else.md');
      const explanation = 'does not contain';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(explanation);
    });
  });
});

describe('edge cases', () => {
  describe('${GRADER}', () => {
    it('fails when the reply has the text in other letter case', () => {
      // ARRANGE
      const output = example('says-the-message-in-capitals.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no text', () => {
      // ARRANGE
      const output = example('says-the-message.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
`;

const EXAMPLES: Readonly<Record<string, string>> = {
  'says-the-message.md': 'msg=say hello\n',
  'says-something-else.md': 'msg=something else\n',
  'says-the-message-in-capitals.md': 'msg=SAY HELLO\n',
};

const PROOF = formatJson({ EX01: { good: 'EX01.good.md', bad: 'EX01.bad.md' } });

const PROOF_FOLDER = `${SUITE_FOLDER}/cases/example/proof`;

export const TEMPLATE_FILES: Readonly<Record<string, string>> = {
  [`skills/${TEMPLATE_SKILL}/SKILL.md`]: SKILL_MD,
  [`skills/${TEMPLATE_SKILL}/${SKILL_MARKDOWN_CONFIG_PATH}`]: SKILL_MARKDOWN_CONFIG,
  [`${SUITE_FOLDER}/promptfooconfig.yaml`]: CONFIG,
  [`${SUITE_FOLDER}/cases/example/example.json`]: CASES,
  [`${PROOF_FOLDER}/proof.json`]: PROOF,
  [`${PROOF_FOLDER}/EX01.good.md`]: 'msg=say hello\n',
  [`${PROOF_FOLDER}/EX01.bad.md`]: 'msg=say goodbye\n',
  [`${GRADER_FOLDER}/grade.ts`]: GRADE,
  [`${GRADER_FOLDER}/grade.test.ts`]: GRADE_TEST,
  ...Object.fromEntries(Object.entries(EXAMPLES).map(([name, text]) => [`${GRADER_FOLDER}/examples/${name}`, text])),
};
