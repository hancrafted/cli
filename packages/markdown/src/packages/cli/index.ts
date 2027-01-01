import type { Command, Outcome } from '@hancrafted/kernel';

import { dispatch } from './lib/each/dispatch.impure.ts';
import { assessHook } from './lib/run/assess-hook.impure.ts';
import type { ExitCode } from './lib/run/exit-codes.types.ts';

const OUTCOME_OF: Readonly<Record<ExitCode, Outcome>> = { 0: 'succeeded', 1: 'answeredNo', 2: 'invalidCall' };

export function createMarkdownCommand(): Command {
  return {
    name: 'markdown',
    summary: 'Check and query a markdown knowledge base against its config',
    run: async (argv, io, { cwd }) => {
      if (argv.length === 2 && argv[0] === 'assess' && argv[1] === '--hook') {
        const out = assessHook(await io.readStdin(), cwd);
        if (out !== '') io.out(out);
        return 'succeeded';
      }
      const { stdout, stderr, code } = dispatch(argv, cwd);
      if (stdout !== '') io.out(stdout);
      if (stderr !== '') io.err(stderr);
      return OUTCOME_OF[code];
    },
  };
}
