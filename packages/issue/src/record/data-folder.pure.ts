import { join } from 'node:path';
import type { AbsolutePath, Machine } from '@hancrafted/kernel';

export const dataFolder = (
  { dataDirectory }: Pick<Machine, 'dataDirectory'>,
  repository: string,
  name: 'decisions' | 'intents' | 'scores',
): AbsolutePath => join(dataDirectory, 'issue', repository.replace('/', '--'), name) as AbsolutePath;
