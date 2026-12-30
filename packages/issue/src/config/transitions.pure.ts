import { valueAt } from './shape.pure.ts';

export const transitionsAt = (document: unknown, state: string): readonly unknown[] => {
  const transitions = valueAt(valueAt(valueAt(document, 'states'), state), 'transitions');
  return Array.isArray(transitions) ? transitions : [];
};
