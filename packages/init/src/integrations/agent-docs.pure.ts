import type { CatalogAdr, PackPlan } from '@hancrafted/adr/contract';

import type { Action, Integration, Label, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const CLAUDE_MD = '@AGENTS.md\n';

const TRACKER_LABELS: Label[] = [
  { name: 'needs-triage', color: 'fbca04', description: 'Maintainer needs to evaluate this issue' },
  { name: 'needs-info', color: 'd876e3', description: 'Waiting on reporter for more information' },
  { name: 'ready-for-agent', color: '0e8a16', description: 'Fully specified, ready for an AFK agent' },
  { name: 'ready-for-human', color: '1d76db', description: 'Requires human implementation' },
  { name: 'wontfix', color: 'ffffff', description: 'Will not be actioned' },
  { name: 'wayfinder:map', color: '5319e7', description: 'Wayfinder: the shared map issue' },
  { name: 'wayfinder:research', color: '0e8a16', description: 'Wayfinder ticket: research (AFK)' },
  { name: 'wayfinder:prototype', color: '1d76db', description: 'Wayfinder ticket: prototype (HITL)' },
  { name: 'wayfinder:grilling', color: 'fbca04', description: 'Wayfinder ticket: grilling or decision (HITL)' },
  { name: 'wayfinder:task', color: 'd93f0b', description: 'Wayfinder ticket: task (HITL or AFK)' },
];

function agentsBlock(standards: boolean): string {
  const rules = [
    '- Commit with `/commit`. Build features and fix bugs with `/tdd`, test first.',
    '- Run `npm run verify` before you finish: it runs the checks CI runs.',
    '- Worktrees, branch names and handoffs (any work with more than one agent): the `/drive` skill. Its project state is `docs/drive/`.',
    ...(standards
      ? [
          '- Coding standards: `CODING_STANDARDS.md` lists the harness ADRs in `.archgate/adrs/`. They are binding, and `archgate check` enforces their rules. It also says how the optional ADR packs are chosen and kept.',
        ]
      : []),
    '- Grilling rounds (`/grilling`, `/grill-with-docs`, `/wayfinder`): read `docs/agents/grilling-format.md` first; it overrides the round format of the skill. In a voice session, read `docs/agents/grilling-voice.md`.',
  ];
  return `## Harness rules

${rules.join('\n')}

## Decision records and glossary

When \`/domain-modeling\` or another engineering skill says "ADR" or \`docs/adr/\`, it means a decision record. Write it to \`docs/decision-records/\` with the frontmatter \`type: decision-record\` and \`title\`. Keep \`type: glossary\` in the frontmatter of \`GLOSSARY.md\`. Engineering skills never write into \`.archgate/adrs/\`. See \`docs/agents/domain.md\`.

## Agent skills

- **Issue tracker**: GitHub Issues through the \`gh\` CLI. See \`docs/agents/issue-tracker.md\`.
- **Triage labels**: the default vocabulary (\`needs-triage\`, \`needs-info\`, \`ready-for-agent\`, \`ready-for-human\`, \`wontfix\`). See \`docs/agents/triage-labels.md\`.
- **Domain docs**: single-context, one \`GLOSSARY.md\` and \`docs/decision-records/\` at the repo root. See \`docs/agents/domain.md\`.`;
}

function packsSection({ selected, optional }: PackPlan): string {
  const installed = selected.map((pack) => pack.id).join(', ');
  const choices = optional.map((pack) => `- \`${pack.id}\`: ${pack.label}`).join('\n');
  const first = optional[0]?.id ?? 'hmod';
  return `## ADR packs

Installed: ${installed}. The core pack is always installed. Optional packs:

${choices}

Add one with \`hancrafted adr sync --pack ${first}\`. The choice is recorded in \`hancrafted.config.yaml\` under \`adr.packs\`, and every later \`hancrafted adr sync\` and \`hancrafted adr sync --check\` keeps the packs that list names. Remove a name from \`adr.packs\` and sync to drop that pack. \`hancrafted init --yes\` installs the core pack only. \`hancrafted adr packs list\` shows every pack and its ADRs.`;
}

function codingStandardsBlock(packs: PackPlan): string {
  const adrs: readonly CatalogAdr[] = packs.adrs;
  const links = adrs.map((adr) => `- [${adr.id}: ${adr.title}](.archgate/adrs/${adr.doc})`);
  return `# Coding standards

The harness ADRs in \`.archgate/adrs/\` are the coding standards of this project. Each one is binding. \`archgate check\` enforces the ADRs that have rules; review checks the rest. Read the ADR that governs the code you change.

${links.join('\n')}

${packsSection(packs)}`;
}

function standardsActions(input: PlanInput): Action[] {
  if (!has(input, 'archgate')) return [];
  const body = codingStandardsBlock(input.bundle.packs);
  return [{ kind: 'managedBlock', path: 'CODING_STANDARDS.md', body, comment: 'html' }];
}

export const agentDocs: Integration = {
  id: 'agent-docs',
  label: 'agent docs — docs/agents, AGENTS.md rules, CODING_STANDARDS.md, tracker labels',

  plan(input) {
    return [
      ...Object.entries(input.bundle.agentDocs).map(([path, contents]): Action => ({
        kind: 'writeFile',
        path,
        contents,
        overwrite: true,
      })),
      {
        kind: 'managedBlock',
        path: 'AGENTS.md',
        body: agentsBlock(has(input, 'archgate')),
        comment: 'html',
      },
      { kind: 'writeFile', path: 'CLAUDE.md', contents: CLAUDE_MD, overwrite: false },
      ...standardsActions(input),
      { kind: 'ensureLabels', labels: TRACKER_LABELS },
    ];
  },
};
