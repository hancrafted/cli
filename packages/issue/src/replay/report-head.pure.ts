import { printable } from '../command/printable.pure.ts';
import { leftIn } from '../score/agent-run.pure.ts';
import { modelsText, unknownModelText } from '../score/unknown-model.pure.ts';
import type { ReplayScored } from './bars.types.ts';
import { pendingIn } from './grade.pure.ts';

const SHOWN_CHARACTERS = 12;

type Note = (scored: ReplayScored) => string | undefined;

function measuredLines({ result: { at, agent, model, effort, hancrafted, hashes } }: ReplayScored): readonly string[] {
  const shown = Object.entries(hashes).map(([name, hash]) => `${name} ${hash.slice(0, SHOWN_CHARACTERS)}`);
  return [
    `Run of ${at}: agent ${agent}, model ${model ?? 'unknown'}, effort ${effort ?? 'default'}, hancrafted ${hancrafted}.`,
    `Hashes: ${shown.join(', ')}.`,
  ];
}

const standInNote: Note = ({ result: { agent, standIn } }) =>
  standIn
    ? `Stand-in: a script answered in place of ${agent}. This run measures no model, and no bar is met.`
    : undefined;

const modelNote: Note = ({ result: { model } }) => {
  const text = unknownModelText(model);
  return text === undefined ? undefined : `${text} No bar is met.`;
};

const modelsNote: Note = ({ result: { results } }) =>
  modelsText(Object.values(results).flatMap(({ agent, earlier = [] }) => [agent, ...earlier]));

const aboutTheCases: Note = ({ set: { notes = [] } }) => (notes.length === 0 ? undefined : notes.join(' '));

const partialNote: Note = ({ set, result: { selected, notSelected } }) => {
  if (notSelected.length === 0) return undefined;
  const ran = set.cases.length - notSelected.length;
  return `Partial run: ${ran} of ${set.cases.length} cases, ${selected.length} agent runs. No bar is met.`;
};

const incompleteNote: Note = ({ result }) => {
  const left = leftIn(result).length;
  const waiting = pendingIn(result).length;
  if (left + waiting === 0) return undefined;
  const runs = `${left} of ${result.selected.length} agent runs have no answer, and --continue runs them`;
  return `Incomplete: ${runs}. ${waiting} answers are stored and not graded, and --continue grades them without an agent. No bar is met.`;
};

const againNote: Note = ({ result: { results } }) => {
  const count = Object.values(results).filter(({ earlier }) => earlier !== undefined).length;
  return count === 0 ? undefined : `Runs that ran again after a failure of the run itself: ${count}.`;
};

const differsNote: Note = ({ differs }) =>
  differs.length === 0
    ? undefined
    : `Not the same as today: ${differs.join(', ')}. The result was measured with other ones.`;

const NOTES: readonly Note[] = [
  standInNote,
  modelNote,
  modelsNote,
  partialNote,
  incompleteNote,
  againNote,
  differsNote,
  aboutTheCases,
];

export function replayHeadLines(scored: ReplayScored): readonly string[] {
  const notes = NOTES.flatMap((note) => note(scored) ?? []);
  return ['# Check score', '', ...measuredLines(scored), ...notes.flatMap((note) => ['', note])].map(printable);
}
