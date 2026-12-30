import type { AgentAnswer, AgentTask, CheckReport, PreparedCommit } from '@hancrafted/kernel';
import type { Ticket } from '../ticket/ticket.types.ts';
import { headCommit } from '../triage/commit.impure.ts';
import { answerObject } from '../triage/judge-run.pure.ts';
import type { Judged } from '../triage/outcome.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import { evidenceSkillText, skillText } from '../triage/run-triage.impure.ts';
import type { JudgedRun } from '../triage/run-triage.types.ts';
import { LIMIT_MINUTES, LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import { citedPaths } from './cited-paths.pure.ts';
import { filesOfCommit } from './commit.impure.ts';
import { conclude } from './conclude.pure.ts';
import { evidenceMessage } from './evidence-message.pure.ts';
import type { Evidence } from './evidence.types.ts';
import { factsOf } from './facts.pure.ts';
import type { Finding } from './finding.types.ts';
import type { Answered, Asking, Investigation, Judging, Offered } from './investigate.types.ts';
import { evidenceIn, judgeOffer } from './judge-evidence.pure.ts';
import { scriptResult } from './script-result.pure.ts';

const CHECK_TOO_LONG = `the checks did not end within the ${LIMIT_MINUTES} minutes of the ticket`;

interface Offer {
  readonly proposal: Proposal;
  readonly evidence: Evidence;
  readonly ticket: Ticket;
  readonly commit: string;
}

function taskOf(run: Asking, prepared: PreparedCommit, ticket: Ticket): AgentTask {
  const { assets, config, agent, model, effort, ended } = run;
  const skills = { skill: skillText(assets), evidenceSkill: evidenceSkillText(assets) };
  return {
    agent,
    place: prepared.place,
    message: evidenceMessage({ ...skills, fields: config.fields, decisions: config.decisions ?? [], ticket }),
    timeoutMilliseconds: Math.max(1, LIMIT_MILLISECONDS - run.spentMilliseconds()),
    ...(model === undefined ? {} : { model }),
    ...(effort === undefined ? {} : { effort }),
    ...(ended === undefined ? {} : { ended }),
  };
}

export const askAgent = (run: Asking, prepared: PreparedCommit, ticket: Ticket): Promise<AgentAnswer> =>
  run.agentHarness.run(taskOf(run, prepared, ticket));

async function checked(run: Investigation, prepared: PreparedCommit, script: string): Promise<CheckReport> {
  const left = LIMIT_MILLISECONDS - run.spentMilliseconds();
  if (left <= 0) throw new Error(CHECK_TOO_LONG);
  let stop: () => void = () => undefined;
  const limit = new Promise<never>((_, reject) => {
    stop = run.clock.repeat(left, () => reject(new Error(CHECK_TOO_LONG)));
  });
  try {
    return await Promise.race([limit, prepared.check(script)]);
  } finally {
    stop();
  }
}

async function findingOf(run: Investigation, prepared: PreparedCommit, offer: Offer): Promise<Finding> {
  const { proposal, evidence, ticket, commit } = offer;
  const { check: offered } = evidence;
  const report = 'script' in offered ? await checked(run, prepared, offered.script) : undefined;
  const check = scriptResult(report, { holds: 'solved', doesNotHold: 'not solved' } as const);
  const goneReport = evidence.gone === undefined ? undefined : await checked(run, prepared, evidence.gone.script);
  const gone = scriptResult(goneReport, { holds: 'gone', doesNotHold: 'still there' } as const);
  const results = { check: check.result, gone: gone.result };
  const concluded = conclude(factsOf({ config: run.config, proposal, labels: ticket.labels, evidence, ...results }));
  const state = Object.entries(run.config.states).find(([, each]) => each.when === concluded.conclusion)?.[0] ?? '';
  return { evidence, check, gone, ...concluded, state, commit };
}

export async function judgeAnswer(run: Judging, { answer, ticket, commit }: Answered): Promise<Offered> {
  const read = answerObject({ answer, limitMinutes: LIMIT_MINUTES });
  if (read.kind === 'failed') return read;
  const paths = citedPaths(evidenceIn(read.object));
  const files = await filesOfCommit(run, { cwd: run.cwd, commit, paths });
  return judgeOffer({ ...read, config: run.config, ticket, files });
}

async function judged(run: Investigation, prepared: PreparedCommit, answered: Answered): Promise<Judged> {
  const { ticket, commit } = answered;
  const offer = await judgeAnswer(run, answered);
  if (offer.kind === 'failed') return offer;
  const finding = await findingOf(run, prepared, { ...offer, ticket, commit });
  return { kind: 'proposed', proposal: offer.proposal, finding };
}

const failed = (step: string, error: unknown): Judged => {
  const reason = error instanceof Error ? error.message : String(error);
  return { kind: 'failed', problems: [`${step}: ${reason}`] };
};

async function inPrepared(run: Investigation, prepared: PreparedCommit, ticket: Ticket): Promise<JudgedRun> {
  if (prepared.problem !== undefined) return { judged: failed('prepare the copy', prepared.problem) };
  let answer: AgentAnswer;
  try {
    answer = await askAgent(run, prepared, ticket);
  } catch (error) {
    return { judged: failed('run the agent', error) };
  }
  const commit = prepared.place.commit;
  try {
    return { answer, judged: await judged(run, prepared, { answer, ticket, commit }) };
  } catch (error) {
    return { answer, judged: failed('check the evidence', error) };
  }
}

export async function investigate(run: Investigation, ticket: Ticket): Promise<JudgedRun> {
  let prepared: PreparedCommit;
  try {
    const commit = run.commit ?? (await headCommit(run, run.cwd));
    prepared = await run.checkWorkshop.prepare({ repository: run.cwd, commit }, run.config.prepare ?? []);
  } catch (error) {
    return { judged: failed('prepare the copy', error) };
  }
  try {
    return await inPrepared(run, prepared, ticket);
  } finally {
    await prepared.close();
  }
}
