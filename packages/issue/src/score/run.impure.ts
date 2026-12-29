import type { TriageConfig } from '../config/config.types.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
import type { TriageRun } from '../triage/run-triage.types.ts';
import type { LabelClassifier } from './classifier.types.ts';
import type { JevInput, Runners } from './run.types.ts';
import type { AgentRun, CaseRun, JevRun, ScoreCase } from './score.types.ts';

async function agentRun(triage: TriageRun, { ticket }: ScoreCase): Promise<AgentRun> {
  const { judged, answer } = await runTriage(triage, ticket);
  return {
    ...(judged.kind === 'proposed' ? { proposal: judged.proposal } : { problems: judged.problems }),
    ...(answer === undefined ? {} : { milliseconds: answer.milliseconds }),
    ...(answer?.usage === undefined ? {} : { usage: answer.usage }),
  };
}

async function jevRun(classifier: LabelClassifier, config: TriageConfig, run: JevInput): Promise<JevRun> {
  const started = run.clock.now();
  const classification = await classifier.classify(run.ticket, config.fields);
  return { ...classification, milliseconds: run.clock.now() - started };
}

async function caseRun({ triage, jev, clock }: Runners, each: ScoreCase): Promise<CaseRun> {
  const agent = await agentRun(triage, each);
  if (jev === undefined) return { agent };
  return { agent, jev: await jevRun(jev, triage.config, { clock, ticket: each.ticket }) };
}

export async function runCases(runners: Runners, cases: readonly ScoreCase[]): Promise<void> {
  const waiting = [...cases];
  const work = async (): Promise<void> => {
    for (let each = waiting.shift(); each !== undefined; each = waiting.shift()) {
      runners.keep(each.id, await caseRun(runners, each));
    }
  };
  await Promise.all(Array.from({ length: Math.min(runners.width, cases.length) }, work));
}
