import type { Ports, ProcessEnvironment } from '@hancrafted/kernel';

export const isGitVariable = (name: string): boolean => name.startsWith('GIT_');

export const gitEnvironment = (machine: Pick<Ports['machine'], 'baseEnvironment'>): ProcessEnvironment =>
  machine.baseEnvironment({}, isGitVariable);
