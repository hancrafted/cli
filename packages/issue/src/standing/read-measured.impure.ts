import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { skillsSent } from '../evidence/skills-text.impure.ts';
import { dataFolder } from '../record/data-folder.pure.ts';
import { projectOf } from '../record/project.pure.ts';
import { ANSWERS_FILE } from '../score/answers.pure.ts';
import { SET_FOLDER } from '../score/answer-key.impure.ts';
import { loadAnswers, loadResult, loadSet } from '../score/files.impure.ts';
import { skillText } from '../triage/run-triage.impure.ts';
import { reasonOf } from '../command/reason-of.pure.ts';
import { measuredLabels } from './measured-labels.pure.ts';
import type { ScoreOfVersion, MeasuredRead } from './standing.types.ts';

const CHECKS = 'checks-';

interface Given {
  readonly ports: Pick<Ports, 'fs' | 'hash' | 'machine' | 'assets'>;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
}

function todaysSet({ ports, config, cwd }: Given) {
  const { fs } = ports;
  const folder = (isAbsolute(SET_FOLDER) ? SET_FOLDER : join(cwd, SET_FOLDER)) as AbsolutePath;
  const isThere = (name: string) => fs.kindOf(join(folder, name) as AbsolutePath, true) !== undefined;
  if (isThere(ANSWERS_FILE)) return loadAnswers(fs, { folder, config, codeAt: '' });
  if (!isThere('set.json')) return undefined;
  const { parsed, text } = loadSet(fs, folder, config);
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('; '));
  return { set: parsed.set, corrections: parsed.corrections, text };
}

function resultFiles({ ports, config, cwd }: Given): readonly AbsolutePath[] {
  const folder = dataFolder(ports.machine, projectOf(config, cwd), 'scores');
  const listed = ports.fs.list(folder);
  if (listed === undefined && ports.fs.kindOf(folder, true) !== undefined) throw new Error(`cannot list ${folder}`);
  return (listed ?? [])
    .map(({ name }) => name)
    .filter((name) => name.endsWith('.json') && !name.startsWith(CHECKS))
    .map((name) => join(folder, name) as AbsolutePath);
}

function read(given: Given): MeasuredRead {
  const { ports, config } = given;
  const today = todaysSet(given);
  if (today === undefined) return { measured: [], setHashes: {}, problems: [] };
  const { set, corrections, text } = today;
  const setHash = ports.hash.sha256(text);
  const skills = {
    triage: ports.hash.sha256(skillText(ports.assets)),
    sent: ports.hash.sha256(skillsSent(ports.assets, config)),
  };
  const measured: readonly (ScoreOfVersion | undefined)[] = resultFiles(given).map((file) => {
    const result = loadResult(ports.fs, file);
    if (result.hashes.set !== setHash) return undefined;
    return measuredLabels({ set, corrections, config, result, differs: [] }, skills);
  });
  return { measured: measured.filter((each) => each !== undefined), setHashes: { labels: setHash }, problems: [] };
}

export function readMeasured(given: Given): MeasuredRead {
  try {
    return read(given);
  } catch (error) {
    return { measured: [], setHashes: {}, problems: [`the label scores cannot be read: ${reasonOf(error)}`] };
  }
}
