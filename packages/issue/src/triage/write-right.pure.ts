import type { PartConfig, TriageConfig } from '../config/config.types.ts';
import type { WriteTarget } from './write.types.ts';

const isAllowed = ({ writes, states }: TriageConfig, target: WriteTarget): boolean => {
  if (target.kind === 'labels') return writes.labels;
  return states[target.to]?.closeAs === undefined ? writes.labels : writes.close;
};

const isForTriage = ({ waiting, states }: TriageConfig, target: WriteTarget): boolean =>
  target.kind === 'labels' ||
  states[waiting]?.transitions.some(({ to, by }) => to === target.to && by === 'triage') === true;

export function triageMay(
  config: TriageConfig,
  { step }: Pick<PartConfig, 'step'>,
  target: WriteTarget,
): 'write' | 'show' {
  return step === 2 && isAllowed(config, target) && isForTriage(config, target) ? 'write' : 'show';
}
