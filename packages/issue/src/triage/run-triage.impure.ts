import type { AgentTask, AssetId } from '@hancrafted/kernel';
import type { Ticket } from '../ticket/ticket.types.ts';
import { judgeRun } from './judge-run.pure.ts';
import { triageMessage } from './message.pure.ts';
import type { Triaged, TriageRun } from './run-triage.types.ts';

const LIMIT_MINUTES = 10;

export const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md' as AssetId;

function taskOf({ assets, config, cwd, commit, agent, model, effort }: TriageRun, ticket: Ticket): AgentTask {
  const skill = assets.text(SKILL_ASSET);
  return {
    agent,
    place: { kind: 'isolated', repository: cwd, commit },
    message: triageMessage({ skill, fields: config.fields, ticket }),
    timeoutMilliseconds: LIMIT_MINUTES * 60_000,
    ...(model === undefined ? {} : { model }),
    ...(effort === undefined ? {} : { effort }),
  };
}

export async function runTriage(run: TriageRun, ticket: Ticket): Promise<Triaged> {
  try {
    const answer = await run.agentHarness.run(taskOf(run, ticket));
    return { answer, judged: judgeRun({ answer, limitMinutes: LIMIT_MINUTES }, run.config, ticket) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { judged: { kind: 'failed', problems: [`run the agent: ${reason}`] } };
  }
}
