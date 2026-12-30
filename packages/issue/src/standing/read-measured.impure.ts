import { join } from 'node:path';
import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import { reasonOf } from '../command/reason-of.pure.ts';
import type { ScoreName, TriageConfig } from '../config/config.types.ts';
import { dateTime } from '../config/shape.pure.ts';
import { skillsSent } from '../evidence/skills-text.impure.ts';
import { dataFolder } from '../record/data-folder.pure.ts';
import { projectOf } from '../record/project.pure.ts';
import { CHECKS_FOLDER, hasReplaySet, loadReplaySet, replayHashes } from '../replay/replay-files.impure.ts';
import { replayResultFrom } from '../replay/replay-result.pure.ts';
import { SET_FOLDER } from '../score/answer-key.impure.ts';
import { ANSWERS_FILE } from '../score/answers.pure.ts';
import { loadAnswers, loadJson, loadResult, loadSet } from '../score/files.impure.ts';
import type { Hashes } from '../score/score.types.ts';
import { messageWithoutTicket } from '../triage/message.pure.ts';
import { skillText } from '../triage/run-triage.impure.ts';
import { measuredChecks } from './measured-checks.pure.ts';
import { measuredLabels } from './measured-labels.pure.ts';
import { SCORE_NAMES } from './scores.pure.ts';
import type { MeasuredRead, ScoreOfVersion, Skills } from './standing.types.ts';

const CHECKS = 'checks-';

const NOTHING: MeasuredRead = { measured: [], setHashes: {}, problems: {} };

interface Given {
  readonly ports: Pick<Ports, 'fs' | 'hash' | 'machine' | 'assets'>;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
}

interface Stored {
  readonly at: string;
  readonly hashes: Hashes;
}

interface Kind<Result extends Stored> {
  readonly score: ScoreName;
  readonly setText: string;
  readonly load: (fs: Fs, file: AbsolutePath) => Result;
  readonly measure: (result: Result) => ScoreOfVersion | undefined;
}

function resultFiles({ ports, config, cwd }: Given, score: ScoreName): readonly AbsolutePath[] {
  const folder = dataFolder(ports.machine, projectOf(config, cwd), 'scores');
  const listed = ports.fs.list(folder);
  if (listed === undefined && ports.fs.kindOf(folder, true) !== undefined) throw new Error(`cannot list ${folder}`);
  return (listed ?? [])
    .map(({ name }) => name)
    .filter((name) => name.endsWith('.json') && name.startsWith(CHECKS) === (score === 'checks'))
    .map((name) => join(folder, name) as AbsolutePath);
}

function resultIn<Result extends Stored>(fs: Fs, { score, load }: Kind<Result>, file: AbsolutePath): Result | string {
  const unread = `the ${SCORE_NAMES[score]} ${file} cannot be read`;
  try {
    const result = load(fs, file);
    return dateTime(result.at, 'at').length > 0 ? `${unread}: its "at" is no time with a zone` : result;
  } catch (error) {
    return `${unread}: ${reasonOf(error)}`;
  }
}

function measuredIn<Result extends Stored>(given: Given, kind: Kind<Result>): MeasuredRead {
  const { fs, hash } = given.ports;
  const setHash = hash.sha256(kind.setText);
  const results = resultFiles(given, kind.score).map((file) => resultIn(fs, kind, file));
  const problems = results.filter((each) => typeof each === 'string');
  return {
    measured: results
      .filter((each) => typeof each !== 'string')
      .filter(({ hashes }) => hashes.set === setHash)
      .flatMap((result) => kind.measure(result) ?? []),
    setHashes: { [kind.score]: setHash },
    problems: problems.length === 0 ? {} : { [kind.score]: problems },
  };
}

function todaysSet({ ports, config, cwd }: Given) {
  const { fs } = ports;
  const folder = join(cwd, SET_FOLDER) as AbsolutePath;
  const isThere = (name: string) => fs.kindOf(join(folder, name) as AbsolutePath, true) !== undefined;
  if (isThere(ANSWERS_FILE)) return loadAnswers(fs, { folder, config, codeAt: '' });
  if (!isThere('set.json')) return undefined;
  const { parsed, text } = loadSet(fs, folder, config);
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('; '));
  return { set: parsed.set, corrections: parsed.corrections, text };
}

function skillsOfToday({ ports, config }: Given): Skills {
  const { hash, assets } = ports;
  const triage = skillText(assets);
  return {
    triage: hash.sha256(triage),
    sent: hash.sha256(skillsSent(assets, config)),
    message: hash.sha256(messageWithoutTicket(triage, config.fields)),
  };
}

function labelScores(given: Given): MeasuredRead {
  const today = todaysSet(given);
  if (today === undefined) return NOTHING;
  const { set, corrections, text } = today;
  const { config } = given;
  const skills = skillsOfToday(given);
  return measuredIn(given, {
    score: 'labels',
    setText: text,
    load: loadResult,
    measure: (result) => measuredLabels({ set, corrections, config, result, differs: [] }, skills),
  });
}

function checkScores(given: Given): MeasuredRead {
  const { ports, config, cwd } = given;
  const folder = join(cwd, CHECKS_FOLDER) as AbsolutePath;
  if (!hasReplaySet(ports.fs, folder)) return NOTHING;
  const { set, solved, text } = loadReplaySet(ports.fs, folder);
  const { message } = replayHashes(ports, config, text);
  return measuredIn(given, {
    score: 'checks',
    setText: text,
    load: (fs, file) => replayResultFrom(loadJson(fs, file)),
    measure: (result) =>
      measuredChecks({ set, solved, result, hashOf: (script) => ports.hash.sha256(script) }, message),
  });
}

function guarded(score: ScoreName, read: () => MeasuredRead): MeasuredRead {
  try {
    return read();
  } catch (error) {
    return { ...NOTHING, problems: { [score]: [`the ${SCORE_NAMES[score]}s cannot be read: ${reasonOf(error)}`] } };
  }
}

export function readMeasured(given: Given): MeasuredRead {
  const labels = guarded('labels', () => labelScores(given));
  const checks = guarded('checks', () => checkScores(given));
  return {
    measured: [...labels.measured, ...checks.measured],
    setHashes: { ...labels.setHashes, ...checks.setHashes },
    problems: { ...labels.problems, ...checks.problems },
  };
}
