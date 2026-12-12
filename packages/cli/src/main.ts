import type { AbsolutePath } from '@hancrafted/kernel';
import { nodeIo } from '@hancrafted/host';
import { execute } from './execute.ts';

process.exitCode = await execute(process.argv.slice(2), nodeIo(), process.cwd() as AbsolutePath);
