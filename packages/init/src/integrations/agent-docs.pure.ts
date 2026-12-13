import type { Action, Ctx, Integration } from '../plan/plan.types.ts';
import { agentsBlock, CLAUDE_MD, codingStandardsBlock, TRACKER_LABELS } from './agent-docs-template.pure.ts';

function standardsActions(ctx: Ctx): Action[] {
  if (!ctx.selected.includes('archgate')) return [];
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
        body: agentsBlock(ctx.selected.includes('archgate')),
        comment: 'html',
      },
      { kind: 'writeFile', path: 'CLAUDE.md', contents: CLAUDE_MD, overwrite: false },
      ...standardsActions(ctx),
      { kind: 'ensureLabels', labels: TRACKER_LABELS },
    ];
  },
};
