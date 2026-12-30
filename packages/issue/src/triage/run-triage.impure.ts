import type { AgentTask, Assets, AssetId } from '@hancrafted/kernel';
import type { TicketText } from '../ticket/ticket.types.ts';
import { judgeRun } from './judge-run.pure.ts';
import { triageMessage } from './message.pure.ts';
import type { JudgedRun, TriageRun } from './run-triage.types.ts';
import { LIMIT_MINUTES } from './time-limit.pure.ts';

const SKILL_ASSET = 'skills/triage-ticket/references/label-ticket.md' as AssetId;

const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/prompts/triage-evidence.md' as AssetId;

export const skillText = (assets: Assets): string => assets.text(SKILL_ASSET);

export const evidenceSkillText = (assets: Assets): string => assets.text(EVIDENCE_SKILL_ASSET);

function taskOf(run: TriageRun, ticket: TicketText): AgentTask {
  const { assets, config, cwd, commit, agent, model, effort } = run;
  return {
    agent,
    place: { kind: 'isolated', repository: cwd, commit },
    message: triageMessage({ skill: skillText(assets), fields: config.fields, ticket }),
    timeoutMilliseconds: run.timeoutMilliseconds,
    ...(model === undefined ? {} : { model }),
    ...(effort === undefined ? {} : { effort }),
  };
}

export async function runTriage(run: TriageRun, ticket: TicketText): Promise<JudgedRun> {
  try {
    const answer = await run.agentHarness.run(taskOf(run, ticket));
    return { answer, judged: judgeRun({ answer, limitMinutes: LIMIT_MINUTES }, run.config, ticket) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { judged: { kind: 'failed', problems: [`run the agent: ${reason}`] } };
  }
}
