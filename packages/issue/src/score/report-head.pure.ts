import { printable } from '../command/printable.pure.ts';
import { leftIn, notRunIn } from './agent-run.pure.ts';
import type { ScoreResult } from './score.types.ts';
import { isPartial } from './tally.pure.ts';
import type { Scored } from './tally.types.ts';
import { modelsText, unknownModelText } from './unknown-model.pure.ts';

const SHOWN_CHARACTERS = 12;

function measuredLines({ at, agent, model, effort, hancrafted, codeAt, hashes }: ScoreResult): readonly string[] {
  const shown = Object.entries(hashes).map(([name, hash]) => `${name} ${hash.slice(0, SHOWN_CHARACTERS)}`);
  return [
    `Run of ${at}: agent ${agent}, model ${model}, effort ${effort ?? 'default'}, hancrafted ${hancrafted}.`,
    `Code at ${codeAt}. Hashes: ${shown.join(', ')}.`,
  ];
}

type Note = (scored: Scored) => string | undefined;

const standInNote: Note = ({ result: { agent, standIn } }) =>
  standIn
    ? `Stand-in: a script answered in place of ${agent}. This run measures no model, and no bar is judged.`
    : undefined;

const modelNote: Note = ({ result: { model } }) => {
  const text = unknownModelText(model);
  return text === undefined ? undefined : `${text} No bar is judged.`;
};

const modelsNote: Note = ({ result: { results } }) =>
  modelsText(Object.values(results).flatMap(({ agent, earlier = [] }) => [agent, ...earlier]));

const partialNote: Note = ({ result, set }) =>
  isPartial({ result, set })
    ? `Partial run: --only ran ${result.selected.length} of ${set.cases.length} cases. No bar is judged.`
    : undefined;

const notRunNote: Note = ({ result, set }) => {
  const notRun = notRunIn(result, set);
  return notRun.length === 0 ? undefined : `Not run: ${notRun.join(', ')}.`;
};

const differsNote: Note = ({ differs }) =>
  differs.length === 0
    ? undefined
    : `Not the same as today: ${differs.join(', ')}. The result was measured with other ones.`;

const jevNote: Note = ({ result: { jev, hashes } }) =>
  jev === undefined || jev.config === hashes.config ? undefined : 'Jev was asked with another config than the agent.';

const incompleteNote: Note = ({ result }) => {
  const all = result.selected.length;
  const left = leftIn(result).length;
  if (left === 0) return undefined;
  return `Incomplete: ${all - left} of ${all} cases have an answer. A case without one is wrong, and --continue runs it. No bar is judged.`;
};

const againNote: Note = ({ result: { results } }) => {
  const count = Object.values(results).filter(({ earlier }) => earlier !== undefined).length;
  if (count === 0) return undefined;
  return `Run again after a failure of the run itself: ${count} ${count === 1 ? 'case' : 'cases'}.`;
};

const notScoredNote: Note = ({ notScored = [] }) =>
  notScored.length === 0
    ? undefined
    : `Not scored, because answers.json holds no answer for them: ${notScored.join(', ')}.`;

const NOTES: readonly Note[] = [
  standInNote,
  modelNote,
  modelsNote,
  partialNote,
  notRunNote,
  differsNote,
  jevNote,
  incompleteNote,
  againNote,
  notScoredNote,
];

export function headLines(scored: Scored): readonly string[] {
  const notes = NOTES.flatMap((note) => note(scored) ?? []);
  return ['# Triage score', '', ...measuredLines(scored.result), ...notes.flatMap((note) => ['', note])].map(printable);
}
