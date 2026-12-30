import { join } from 'node:path';
import type { AbsolutePath, AgentHarness } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import { dataFolder } from '../record/data-folder.pure.ts';
import { projectOf } from '../record/project.pure.ts';
import { leftIn } from '../score/agent-run.pure.ts';
import { refuseAnswerKey, SET_FOLDER } from '../score/answer-key.impure.ts';
import { columnsOf, readingText, rulesOf, ticketHashesOf, ticketsReadAnew } from '../score/basis-of-result.pure.ts';
import { differencesFrom, hashesThatDiffer } from '../score/differences.pure.ts';
import { ANSWERS_FILE } from '../score/answers.pure.ts';
import { loadAnswers, loadResult, loadSet } from '../score/files.impure.ts';
import { exposedKeyProblem, requestyKey } from '../score/requesty-key.pure.ts';
import type { ScoreResult } from '../score/score.types.ts';
import { fieldsText, messageWithoutTicket } from '../triage/message.pure.ts';
import { headCommit } from '../triage/commit.impure.ts';
import { skillText } from '../triage/run-triage.impure.ts';
import type { ContinueArgs, NewRunArgs, StoredArgs } from './args.types.ts';
import { under } from './propose.impure.ts';
import { writeFallsBefore } from './score-standings.impure.ts';
import type { ScoreBasis, Plan, ScoreRequest } from './score-command.types.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const SET_FILE = 'set.json';

export const scoreHarness = ({ ports }: Pick<ScoreRequest, 'ports'>): AgentHarness =>
  ports.scoreHarness ?? ports.agentHarness;

async function loadedSet({ ports, cwd }: ScoreRequest, folder: AbsolutePath, config: TriageConfig) {
  const { fs } = ports;
  if (fs.kindOf(join(folder, ANSWERS_FILE) as AbsolutePath, true) !== undefined) {
    const codeAt = await headCommit(ports, cwd);
    const loaded = loadAnswers(fs, { folder, config, codeAt });
    return { ...loaded, keyFile: ANSWERS_FILE };
  }
  if (fs.kindOf(join(folder, SET_FILE) as AbsolutePath, true) === undefined) {
    throw new Error(`${folder} holds neither ${SET_FILE} nor ${ANSWERS_FILE}`);
  }
  const { parsed, text } = loadSet(fs, folder, config);
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  return { set: parsed.set, corrections: parsed.corrections, text, keyFile: SET_FILE };
}

async function basisOf(request: ScoreRequest): Promise<ScoreBasis> {
  const { ports, args, cwd } = request;
  const { hash, assets } = ports;
  const read = loadConfig(ports, under(cwd, args.config ?? CONFIG_FILE));
  if (read.kind === 'refused') throw new Error(read.problems.join('\n'));
  const { config } = read;
  const folder = under(cwd, args.set ?? SET_FOLDER);
  const { text, ...loaded } = await loadedSet(request, folder, config);
  const skill = skillText(assets);
  const hashes = {
    set: hash.sha256(text),
    ...(loaded.keyFile === ANSWERS_FILE ? { reading: hash.sha256(readingText(config)) } : {}),
    config: hash.sha256(fieldsText(config.fields)),
    skill: hash.sha256(skill),
    message: hash.sha256(messageWithoutTicket(skill, config.fields)),
  };
  return { config, folder, hashes, ...loaded };
}

function projectFor({ cwd }: ScoreRequest, { config, keyFile }: ScoreBasis): string {
  if (keyFile === ANSWERS_FILE || config.tracker !== undefined) return projectOf(config, cwd);
  throw new Error('the config names no tracker: add "tracker", the result is stored under its repository');
}

function selectedOf({ only }: NewRunArgs, { set }: ScoreBasis): readonly string[] {
  const ids = set.cases.map((each) => each.id);
  const unknown = only?.find((id) => !ids.includes(id));
  if (unknown !== undefined) throw new Error(`the set has no case ${JSON.stringify(unknown)}`);
  return only === undefined ? ids : ids.filter((id) => only.includes(id));
}

export function refuseExposedKey({ ports }: Pick<ScoreRequest, 'ports'>): void {
  const problem = exposedKeyProblem(ports.machine.variables);
  if (problem !== undefined) throw new Error(problem);
}

export function refuseHarness(request: Pick<ScoreRequest, 'ports'>, agent: ScoreResult['agent']): void {
  const { refusal } = scoreHarness(request).traits(agent);
  if (refusal !== undefined) throw new Error(refusal);
}

async function refuseAgent(
  request: ScoreRequest,
  basis: ScoreBasis,
  { agent, codeAt: commit }: Pick<ScoreResult, 'agent' | 'codeAt'>,
): Promise<void> {
  const { ports, cwd } = request;
  refuseHarness(request, agent);
  const { folder, keyFile } = basis;
  await refuseAnswerKey(ports, { cwd, folder, keyFile, commit });
}

export const isStandIn = (request: Pick<ScoreRequest, 'ports'>, agent: ScoreResult['agent']): boolean =>
  scoreHarness(request).traits(agent).standIn === true;

export function refuseEffort(
  request: Pick<ScoreRequest, 'ports'>,
  { agent, effort }: { readonly agent: ScoreResult['agent']; readonly effort?: string | undefined },
): void {
  if (effort === undefined || scoreHarness(request).traits(agent).efforts.includes(effort)) return;
  throw new Error(`${agent} has no effort ${JSON.stringify(effort)}`);
}

const readBy = ({ ports }: ScoreRequest, { config, set }: ScoreBasis, selected: readonly string[]) => ({
  rules: rulesOf(config),
  columns: columnsOf(config),
  ticketHashes: ticketHashesOf(
    ports.hash,
    set.cases.filter(({ id }) => selected.includes(id)),
  ),
});

async function newPlan(request: ScoreRequest<NewRunArgs>): Promise<Plan> {
  refuseExposedKey(request);
  const { ports, args, settings } = request;
  const basis = await basisOf(request);
  const folder = dataFolder(ports.machine, projectFor(request, basis), 'scores');
  const selected = selectedOf(args, basis);
  refuseEffort(request, args);
  await refuseAgent(request, basis, { agent: args.agent, codeAt: basis.set.codeAt });
  if (args.only === undefined)
    await writeFallsBefore(request, basis, { score: 'labels', ...args, effort: args.effort ?? null });
  const at = new Date(ports.clock.now()).toISOString();
  const name = `${at.replace(/[:.]/g, '')}-${ports.machine.randomId().slice(0, 8)}.json`;
  const result: ScoreResult = {
    at,
    hancrafted: settings.version,
    hashes: basis.hashes,
    agent: args.agent,
    standIn: isStandIn(request, args.agent),
    model: args.model,
    effort: args.effort ?? null,
    codeAt: basis.set.codeAt,
    source: basis.folder,
    ...readBy(request, basis, selected),
    selected,
    notSelected: basis.set.cases.map(({ id }) => id).filter((id) => !selected.includes(id)),
    complete: false,
    results: {},
  };
  return { ...basis, result, file: `${folder}/${name}` as AbsolutePath };
}

function refuseOtherText({ ports }: ScoreRequest, { set }: ScoreBasis, result: ScoreResult): void {
  const readAnew = ticketsReadAnew(result, ticketHashesOf(ports.hash, set.cases));
  if (readAnew.length === 0) return;
  throw new Error(`cannot continue: the agent would read another text than in the result: ${readAnew.join(', ')}`);
}

async function continuedPlan(request: ScoreRequest<ContinueArgs>): Promise<Plan> {
  refuseExposedKey(request);
  const { ports, args, cwd, settings } = request;
  const basis = await basisOf(request);
  const file = under(cwd, args.result);
  const result = loadResult(ports.fs, file);
  const standIn = isStandIn(request, result.agent);
  const differs = differencesFrom(result, { hashes: basis.hashes, hancrafted: settings.version, standIn });
  if (differs.length > 0) throw new Error(`cannot continue: not the same as in the result: ${differs.join(', ')}`);
  refuseOtherText(request, basis, result);
  if (leftIn(result).length === 0) throw new Error(`${file} has no case left to run; --rescore reports it`);
  await refuseAgent(request, basis, result);
  if (result.notSelected?.length === 0)
    await writeFallsBefore(request, basis, { score: 'labels', ...result, startedAt: result.at });
  return { ...basis, result, file };
}

function refuseJev({ ports }: ScoreRequest): void {
  if (ports.jev?.live !== true) {
    throw new Error('--jev calls requesty.ai, which costs money; set EVALS_LIVE=1 to opt in');
  }
  if (requestyKey(ports.machine.variables) === undefined) {
    throw new Error('--jev needs a key of requesty.ai in REQUESTY_API_KEY');
  }
}

async function storedPlan(request: ScoreRequest<StoredArgs>): Promise<Plan> {
  const { ports, args, cwd } = request;
  if (args.mode === 'jev') refuseJev(request);
  const basis = await basisOf(request);
  const file = under(cwd, args.result);
  const result = loadResult(ports.fs, file);
  const differs = hashesThatDiffer(result, basis.hashes);
  if (differs.includes('set')) {
    throw new Error(
      `${file} was measured on another set than ${basis.folder} holds; not the same as today: ${differs.join(', ')}`,
    );
  }
  return { ...basis, result, file };
}

export async function planOf(request: ScoreRequest): Promise<Plan> {
  const { args } = request;
  if (args.mode === 'run') return newPlan({ ...request, args });
  if (args.mode === 'continue') return continuedPlan({ ...request, args });
  return storedPlan({ ...request, args });
}
