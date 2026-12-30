import { basename } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';

export const projectOf = ({ tracker }: TriageConfig, cwd: AbsolutePath): string =>
  tracker?.repository ?? `local/${basename(cwd)}`;
