export const SKILL = 'demo';

const SUITE = `evals/skills/${SKILL}`;

const SKILL_MD = `---
name: ${SKILL}
description: A demo skill for the adopter eval check.
---

Say hello.
`;

const CONFIG = `description: ${SKILL}, driven by the fake agent
providers:
  - id: hancrafted:provider
    label: fake
    config:
      agent: fake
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

const GRADER = `import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const grade: Grader = (output, context) => {
  const expected = String(context.config?.expect);
  const pass = output.includes('skill=---') && output.includes(expected);
  return verdict(pass, pass ? 'echoed the skill and the note line' : 'the reply lacks the expected line');
};

export default grade;
`;

interface Case {
  id: string;
  description: string;
  vars: Record<string, string>;
  expect: string;
}

const caseOf = ({ id, description, vars, expect }: Case) => ({
  description: `${id} · ${description}`,
  vars,
  assert: [{ type: 'javascript', value: 'file://graders/code/echoes-note/grade.ts', config: { expect } }],
  metadata: { id, suite: 'echo', why: description },
});

const CASES = [
  caseOf({
    id: 'ECHO01',
    description: 'note-seen: the reply holds the fixture note',
    vars: { message: 'say hello', fixture: 'note-present' },
    expect: 'note=a saved note',
  }),
  caseOf({
    id: 'ECHO02',
    description: 'note-missing: the reply holds no note',
    vars: { message: 'say hello' },
    expect: 'note=none',
  }),
];

export const EXPECTED_ROWS: Readonly<Record<string, string>> = {
  ECHO01: 'skill=--- note=a saved note msg=say hello',
  ECHO02: 'skill=--- note=none msg=say hello',
};

export const SUITE_FILES: Readonly<Record<string, string>> = {
  [`skills/${SKILL}/SKILL.md`]: SKILL_MD,
  [`${SUITE}/promptfooconfig.yaml`]: CONFIG,
  [`${SUITE}/cases/echo/echo.json`]: `${JSON.stringify(CASES, null, 2)}\n`,
  [`${SUITE}/fixtures/note-present/NOTE.md`]: 'a saved note\n',
  [`${SUITE}/graders/code/echoes-note/grade.ts`]: GRADER,
};
