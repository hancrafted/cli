import type { AbsolutePath, AgentHarness, ExitCode, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import { loadResult, loadSet, refuseAnswerKey, resultFolder, textOf } from '../score/files.impure.ts';
import { createJevClassifier } from '../score/jev.impure.ts';
import { reportOf } from '../score/report.pure.ts';
import { runCases } from '../score/run.impure.ts';
import type { CaseRun, ScoreResult } from '../score/score.types.ts';
import { barsMet, talliesOf } from '../score/tally.pure.ts';
import type { Scored } from '../score/tally.types.ts';
import { SKILL_ASSET } from '../triage/run-triage.impure.ts';
import { printable } from './printable.pure.ts';
import { under } from './propose.impure.ts';
import { SCORE_USAGE } from './score-args.pure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const SET_FOLDER = 'evals/issue/labels';

const OPT_IN = '--jev calls requesty.ai, which costs money; set EVALS_LIVE=1 to opt in';

function loaded({ ports, args, cwd }: ScoreRequest): Omit<Plan, 'result' | 'file'> {
  const configFile = under(cwd, args.config ?? CONFIG_FILE);
  const read = loadConfig(ports.fs, configFile);
  if (read.kind === 'refused') throw new Error(read.problems.join('\n'));
  const { config } = read;
  const folder = under(cwd, args.set ?? SET_FOLDER);
  const { parsed, text } = loadSet(ports.fs, folder, config);
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  const hashes = { set: ports.hash.sha256(text), config: ports.hash.sha256(textOf(ports.fs, configFile)) };
  return { config, folder, hashes, set: parsed.set, corrections: parsed.corrections };
}

function repositoryOf({ tracker }: TriageConfig): string {
  if (tracker !== undefined) return tracker.repository;
  throw new Error('the config names no tracker: add "tracker", the result is stored under its repository');
}

const scoreHarness = ({ ports }: ScoreRequest): AgentHarness => ports.scoreHarness ?? ports.agentHarness;

function selectedOf({ args }: ScoreRequest, { set }: Omit<Plan, 'result' | 'file'>): readonly string[] {
  const ids = set.cases.map((each) => each.id);
  const unknown = (args.only ?? []).find((id) => !ids.includes(id));
  if (unknown !== undefined) throw new Error(`the set has no case ${JSON.stringify(unknown)}`);
  return args.only === undefined ? ids : ids.filter((id) => args.only?.includes(id));
}

function refuseRun(request: ScoreRequest): void {
  const { args, ports } = request;
  const traits = scoreHarness(request).traits(args.agent);
  if (args.effort !== undefined && !traits.efforts.includes(args.effort)) {
    throw new Error(`${args.agent} has no effort ${JSON.stringify(args.effort)}`);
  }
  if (traits.refusal !== undefined) throw new Error(traits.refusal);
  if (args.jev) refuseJev(ports.jev);
}

function refuseJev(access: ScoreRequest['ports']['jev']): void {
  if (access?.live !== true) throw new Error(OPT_IN);
  if (!access.apiKey?.trim()) throw new Error('--jev needs a key of requesty.ai in REQUESTY_API_KEY');
}

function started(request: ScoreRequest, base: Omit<Plan, 'result' | 'file'>): Plan {
  const { ports, args } = request;
  const at = new Date(ports.clock.now()).toISOString();
  const name = `${at.replace(/[:.]/g, '')}-${ports.machine.randomId().slice(0, 8)}.json`;
  const folder = resultFolder(ports, repositoryOf(base.config));
  const result: ScoreResult = {
    at,
    set: base.hashes.set,
    config: base.hashes.config,
    skill: ports.hash.sha256(ports.assets.text(SKILL_ASSET)),
    agent: args.agent,
    model: args.model ?? null,
    effort: args.effort ?? null,
    codeAt: base.set.codeAt,
    jev: args.jev,
    selected: selectedOf(request, base),
    complete: false,
    results: {},
  };
  return { ...base, result, file: `${folder}/${name}` as AbsolutePath };
}

function stored({ ports, args, cwd }: ScoreRequest, base: Omit<Plan, 'result' | 'file'>): Plan {
  const file = under(cwd, args.rescore ?? '');
  const result = loadResult(ports.fs, file);
  if (result.set !== base.hashes.set) throw new Error(`${file} was measured on another set than ${base.folder} holds`);
  return { ...base, result, file };
}

async function planOf(request: ScoreRequest): Promise<Plan> {
  const base = loaded(request);
  if (request.args.rescore !== undefined) return stored(request, base);
  repositoryOf(base.config);
  selectedOf(request, base);
  refuseRun(request);
  const { ports, cwd } = request;
  await refuseAnswerKey(ports, { cwd, folder: base.folder, commit: base.set.codeAt });
  return started(request, base);
}

function classifierOf({ ports, args }: ScoreRequest) {
  const access = ports.jev;
  if (!args.jev || access === undefined) return undefined;
  return createJevClassifier({ fetch: access.fetch, apiKey: (access.apiKey ?? '').trim(), clock: ports.clock });
}

function writeResult({ ports }: ScoreRequest, { file }: Plan, result: ScoreResult): void {
  ports.fs.makeDirectory(file.slice(0, file.lastIndexOf('/')) as AbsolutePath, false);
  ports.fs.write(file, `${JSON.stringify(result, undefined, 2)}\n`);
}

async function measured(request: ScoreRequest, plan: Plan): Promise<ScoreResult> {
  const { ports, args, cwd, io } = request;
  const results: Record<string, CaseRun> = {};
  const now = (): ScoreResult => ({
    ...plan.result,
    results,
    complete: plan.result.selected.every((id) => results[id] !== undefined),
  });
  const keep = (id: string, run: CaseRun): void => {
    results[id] = run;
    writeResult(request, plan, now());
    const done = `${Object.keys(results).length} of ${plan.result.selected.length}`;
    io.err(`issue score: ${printable(id)} ${run.agent.proposal === undefined ? 'failed' : 'answered'} (${done})\n`);
  };
  const triage = {
    agentHarness: scoreHarness(request),
    assets: ports.assets,
    config: plan.config,
    cwd,
    commit: plan.set.codeAt,
    agent: args.agent,
    model: args.model,
    effort: args.effort,
  };
  writeResult(request, plan, now());
  const cases = plan.set.cases.filter((each) => plan.result.selected.includes(each.id));
  await runCases({ triage, clock: ports.clock, jev: classifierOf(request), width: args.parallel, keep }, cases);
  return now();
}

const clean = (_key: string, value: unknown): unknown => (typeof value === 'string' ? printable(value) : value);

function report(
  io: Io,
  { args, ports }: ScoreRequest,
  { scored, file }: { scored: Scored; file: AbsolutePath },
): ExitCode {
  const text = reportOf(scored);
  const markdown = `${file.replace(/\.json$/, '')}.md`;
  ports.fs.write(markdown as AbsolutePath, text);
  const tallies = talliesOf(scored);
  if (args.json) io.out(`${JSON.stringify({ file, ...scored.result, scores: tallies }, clean)}\n`);
  else io.out(text);
  io.err(`issue score: result ${printable(file)}, report ${printable(markdown)}\n`);
  return barsMet(tallies) ? 0 : 1;
}

function refused(io: Io, message: string): ExitCode {
  const lines = message.split('\n').map((line) => `issue score: ${printable(line)}`);
  io.err(`${lines.join('\n')}\n${SCORE_USAGE}\n`);
  return 2;
}

export async function score(request: ScoreRequest): Promise<ExitCode> {
  const { io } = request;
  let plan: Plan;
  try {
    plan = await planOf(request);
  } catch (error) {
    return refused(io, error instanceof Error ? error.message : String(error));
  }
  const result = request.args.rescore === undefined ? await measured(request, plan) : plan.result;
  const { set, corrections, config, file } = plan;
  return report(io, request, { scored: { set, corrections, config, result }, file });
}
