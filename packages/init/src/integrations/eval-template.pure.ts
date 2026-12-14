import { formatJson } from '../plan/json-format.pure.ts';

const TEMPLATE_SKILL = 'example';

const GRADER = 'echoes-the-message';

const SKILL_MD = `---
name: ${TEMPLATE_SKILL}
description: A placeholder skill that the example eval suite installs. Replace it with a skill of yours, or delete it with its suite.
---

# Example

Reply with the message you were given.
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
tests: file://cases/*.json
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

const GRADE_TEST = `import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

describe('success cases', () => {
  describe('${GRADER}', () => {
    it('passes when the reply contains the text', () => {
      // ARRANGE
      const output = 'msg=say hello';

      // ACT
      const result = grade(output, { config: { text: 'say hello' } });

      // ASSERT
      expect(result).toMatchObject({ pass: true, score: 1 });
    });
  });
});

describe('failure cases', () => {
  describe('${GRADER}', () => {
    it('fails when the reply lacks the text, and says why', () => {
      // ARRANGE
      const output = 'msg=something else';

      // ACT
      const result = grade(output, { config: { text: 'say hello' } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('does not contain');
    });
  });
});

describe('edge cases', () => {
  describe('${GRADER}', () => {
    it('fails when the assertion names no text', () => {
      // ARRANGE
      const output = 'msg=say hello';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
`;

export const TEMPLATE_FILES: Readonly<Record<string, string>> = {
  [`skills/${TEMPLATE_SKILL}/SKILL.md`]: SKILL_MD,
  [`evals/skills/${TEMPLATE_SKILL}/promptfooconfig.yaml`]: CONFIG,
  [`evals/skills/${TEMPLATE_SKILL}/cases/example.json`]: CASES,
  [`evals/skills/${TEMPLATE_SKILL}/graders/code/${GRADER}/grade.ts`]: GRADE,
  [`evals/skills/${TEMPLATE_SKILL}/graders/code/${GRADER}/grade.test.ts`]: GRADE_TEST,
};
