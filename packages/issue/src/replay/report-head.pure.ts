import { printable } from '../command/printable.pure.ts';
import { leftIn } from '../score/agent-run.pure.ts';
import type { ReplayScored } from './bars.types.ts';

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

const modelNote: Note = ({ result: { model } }) =>
  model === null ? 'The model is unknown, because the run named none with --model. No bar is met.' : undefined;

const partialNote: Note = ({ set, result: { selected, notSelected } }) => {
  if (notSelected.length === 0) return undefined;
  const ran = set.cases.length - notSelected.length;
  return `Partial run: ${ran} of ${set.cases.length} cases, ${selected.length} agent runs. No bar is met.`;
};

const incompleteNote: Note = ({ result }) => {
  const left = leftIn(result).length;
  if (left === 0) return undefined;
  return `Incomplete: ${left} of ${result.selected.length} agent runs have no answer, and --continue runs them. No bar is met.`;
};

const againNote: Note = ({ result: { results } }) => {
  const count = Object.values(results).filter(({ earlier }) => earlier !== undefined).length;
  return count === 0 ? undefined : `Runs that ran again after a failure of the run itself: ${count}.`;
};

const differsNote: Note = ({ differs }) =>
  differs.length === 0
    ? undefined
    : `Not the same as today: ${differs.join(', ')}. The result was measured with other ones.`;

const NOTES: readonly Note[] = [standInNote, modelNote, partialNote, incompleteNote, againNote, differsNote];

export function headLines(scored: ReplayScored): readonly string[] {
  const notes = NOTES.flatMap((note) => note(scored) ?? []);
  return ['# Check score', '', ...measuredLines(scored), ...notes.flatMap((note) => ['', note])].map(printable);
}
