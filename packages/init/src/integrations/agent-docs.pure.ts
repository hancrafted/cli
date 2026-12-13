import type { Action, Integration, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { agentsBlock, CLAUDE_MD, codingStandardsBlock, TRACKER_LABELS } from './agent-docs-template.pure.ts';

function standardsActions(ctx: PlanInput): Action[] {
  if (!has(ctx, 'archgate')) return [];
  const body = codingStandardsBlock(ctx.bundle.packs.adrs);
  return [{ kind: 'managedBlock', path: 'CODING_STANDARDS.md', body, comment: 'html' }];
}

export const agentDocs: Integration = {
  id: 'agent-docs',
  label: 'agent docs — docs/agents, AGENTS.md rules, CODING_STANDARDS.md, tracker labels',

  plan(ctx) {
    return [
      ...Object.entries(ctx.bundle.agentDocs).map(([path, contents]): Action => ({
        kind: 'writeFile',
        path,
        contents,
        overwrite: true,
      })),
      {
        kind: 'managedBlock',
        path: 'AGENTS.md',
        body: agentsBlock(has(ctx, 'archgate')),
        comment: 'html',
      },
      { kind: 'writeFile', path: 'CLAUDE.md', contents: CLAUDE_MD, overwrite: false },
      ...standardsActions(ctx),
      { kind: 'ensureLabels', labels: TRACKER_LABELS },
    ];
  },
};
