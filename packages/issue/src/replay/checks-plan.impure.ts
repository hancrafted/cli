import type { AbsolutePath } from '@hancrafted/kernel';
import { under } from '../command/propose.impure.ts';
import { isStandIn, refuseEffort, refuseExposedKey, refuseHarness } from '../command/score-plan.impure.ts';
import { writeFallsBefore } from '../command/score-standings.impure.ts';
import { dataFolder } from '../record/data-folder.pure.ts';
import { projectOf } from '../record/project.pure.ts';
import { leftIn } from '../score/agent-run.pure.ts';
import { differencesFrom, hashesThatDiffer } from '../score/differences.pure.ts';
import { loadJson } from '../score/files.impure.ts';
import { checksBasis } from './checks-basis.impure.ts';
import type { ChecksBasis, ChecksPlan, ChecksRequest } from './checks-command.types.ts';
import { refuseMissingCommits } from './clones.impure.ts';
import { pendingIn } from './grade.pure.ts';
import type { ContinueChecksArgs, NewChecksArgs, RescoreChecksArgs } from './replay-args.types.ts';
import { replayResultFrom } from './replay-result.pure.ts';
import type { ReplayResult } from './replay-result.types.ts';
import type { ReplayCase, ReplaySet } from './replay-set.types.ts';
import { caseOfRun, runsOf } from './runs.pure.ts';

function chosenOf({ only, bugs }: NewChecksArgs, { cases }: ReplaySet): readonly ReplayCase[] {
  const unknown = only?.find((id) => !cases.some((each) => each.id === id));
  if (unknown !== undefined) throw new Error(`the set has no case ${JSON.stringify(unknown)}`);
  return cases.filter((each) => (bugs ? each.bug : (only?.includes(each.id) ?? true)));
}

const idsOf = (cases: readonly ReplayCase[]): readonly string[] => runsOf(cases).map(({ id }) => id);

async function refuseClones(
  request: ChecksRequest<NewChecksArgs | ContinueChecksArgs>,
  { set }: ChecksBasis,
  runs: readonly string[],
): Promise<void> {
  const needed = new Set(runs.map(caseOfRun));
  const cases = set.cases.filter(({ id }) => needed.has(id));
  await refuseMissingCommits(request.ports, under(request.cwd, request.args.clones), cases);
}

function emptyResult(
  request: ChecksRequest<NewChecksArgs>,
  basis: ChecksBasis,
  chosen: readonly ReplayCase[],
): ReplayResult {
  const { ports, args, settings } = request;
  return {
    at: new Date(ports.clock.now()).toISOString(),
    hancrafted: settings.version,
    hashes: basis.hashes,
    agent: args.agent,
    standIn: isStandIn(request, args.agent),
    model: args.model ?? null,
    effort: args.effort ?? null,
    selected: idsOf(chosen),
    notSelected: basis.set.cases.filter((each) => !chosen.includes(each)).map(({ id }) => id),
    complete: false,
    results: {},
  };
}

async function newPlan(request: ChecksRequest<NewChecksArgs>): Promise<ChecksPlan> {
  refuseExposedKey(request);
  const { ports, args, cwd } = request;
  const basis = checksBasis(request);
  const chosen = chosenOf(args, basis.set);
  refuseEffort(request, args);
  refuseHarness(request, args.agent);
  await refuseClones(request, basis, idsOf(chosen));
  if (chosen.length === basis.set.cases.length) {
    const { agent, model = null, effort = null } = args;
    await writeFallsBefore(request, basis, { score: 'checks', agent, model, effort });
  }
  const result = emptyResult(request, basis, chosen);
  const folder = dataFolder(ports.machine, projectOf(basis.config, cwd), 'scores');
  const name = `checks-${result.at.replace(/[:.]/g, '')}-${ports.machine.randomId().slice(0, 8)}.json`;
  return { ...basis, result, file: `${folder}/${name}` as AbsolutePath };
}

async function continuedPlan(request: ChecksRequest<ContinueChecksArgs>): Promise<ChecksPlan> {
  refuseExposedKey(request);
  const { ports, args, cwd, settings } = request;
  const basis = checksBasis(request);
  const file = under(cwd, args.result);
  const result = replayResultFrom(loadJson(ports.fs, file));
  const today = { hashes: basis.hashes, hancrafted: settings.version, standIn: isStandIn(request, result.agent) };
  const differs = differencesFrom(result, today);
  if (differs.length > 0) throw new Error(`cannot continue: not the same as in the result: ${differs.join(', ')}`);
  const left = leftIn(result);
  const needed = [...left, ...pendingIn(result)];
  if (needed.length === 0) throw new Error(`${file} has no run and no grading left; --rescore reports it`);
  if (left.length > 0) refuseHarness(request, result.agent);
  await refuseClones(request, basis, needed);
  if (left.length > 0 && result.notSelected.length === 0)
    await writeFallsBefore(request, basis, { score: 'checks', ...result, startedAt: result.at });
  return { ...basis, result, file };
}

function storedPlan(request: ChecksRequest<RescoreChecksArgs>): ChecksPlan {
  const { ports, args, cwd } = request;
  const basis = checksBasis(request);
  const file = under(cwd, args.result);
  const result = replayResultFrom(loadJson(ports.fs, file));
  if (hashesThatDiffer(result, basis.hashes).includes('set')) {
    throw new Error(`${file} was measured on another set than the one of today`);
  }
  return { ...basis, result, file };
}

export async function checksPlan(request: ChecksRequest): Promise<ChecksPlan> {
  const { args } = request;
  if (args.mode === 'run') return newPlan({ ...request, args });
  if (args.mode === 'continue') return continuedPlan({ ...request, args });
  return storedPlan({ ...request, args });
}
