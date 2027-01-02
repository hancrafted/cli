import type { Action, Integration, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { LEARNINGS_FIELD_RULES, LEARNINGS_HEADING_RULES } from './learnings-rules.pure.ts';
import { LEARNINGS_CHECK } from './skills.pure.ts';

const ARCHGATE_DOCS_CONFIG_PATH = '.archgate/hancrafted.config.yaml';

const DOCUMENT_RULES = `      - ruleId: decision-record
        folders: [docs/decision-records/]
        intent: A decision record keeps the reason for one design decision, so it says what it is and names the decision
        fields:
          type:
            presence: required
            allowed:
              - value: decision-record
                intent: The reason for one design decision, written by the domain-modeling skill.
          title:
            presence: required
      - ruleId: agent-doc
        folders: [docs/agents/]
        intent: The files in docs/agents/ tell the agent skills how this repo works, so every file says it is an agent doc
        fields:
          type:
            presence: required
            allowed:
              - value: agent-doc
                intent: Method and setup that the agent skills read.
      - ruleId: glossary
        folders: [./]
        fileNames: [GLOSSARY.md]
        intent: The glossary holds the ubiquitous language, so it says what it is
        fields:
          type:
            presence: required
            allowed:
              - value: glossary
                intent: The terms of this project, each with the one meaning it has here.
`;

const SECTION_START = `
# The rules for the docs that agents maintain. The first rule that matches a file wins, and a file that no rule
# names is ungoverned. Add a rule to govern more files.
markdown:
  frontmatter:
    rules:
`;

export function markdownSection(input: Pick<PlanInput, 'answers'>): string {
  if (!has(input, 'markdown')) return '';
  return has(input, 'skills')
    ? `${SECTION_START}${LEARNINGS_FIELD_RULES}${DOCUMENT_RULES}${LEARNINGS_HEADING_RULES}`
    : `${SECTION_START}${DOCUMENT_RULES}`;
}

const ARCHGATE_DOCS_CONFIG = `# The config of hancrafted markdown for .archgate/. The walker never enters a dot-directory,
# so check:docs runs a second time with --root .archgate and this config. From
# that root, the ADR folder is adrs/. The root config does not govern a top-level adrs/ of the project.
markdown:
  frontmatter:
    rules:
      - ruleId: archgate-adr
        folders: [adrs/]
        intent: archgate reads an ADR by its frontmatter, so every ADR says it is an ADR and names its decision
        fields:
          type:
            presence: required
            allowed:
              - value: adr
                intent: An archgate ADR in .archgate/adrs/.
          title:
            presence: required
`;

function checkDocsScript(input: PlanInput): string {
  const runs = ['hancrafted markdown check'];
  if (has(input, 'archgate'))
    runs.push(`hancrafted markdown check --root .archgate --config ${ARCHGATE_DOCS_CONFIG_PATH}`);
  if (has(input, 'evals')) runs.push('hancrafted markdown check --each skills');
  if (has(input, 'skills')) runs.push(LEARNINGS_CHECK);
  return runs.join(' && ');
}

export const markdown: Integration = {
  id: 'markdown',
  label: 'markdown — frontmatter governance for agent-maintained docs',

  plan(input) {
    const archgateDocs: Action[] = has(input, 'archgate')
      ? [{ kind: 'writeFile', path: ARCHGATE_DOCS_CONFIG_PATH, contents: ARCHGATE_DOCS_CONFIG, overwrite: false }]
      : [];
    return [
      ...archgateDocs,
      { kind: 'mergePackageJson', patch: { scripts: { 'check:docs': checkDocsScript(input) } } },
    ];
  },
};
