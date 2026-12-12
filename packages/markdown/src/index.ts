import type { Command } from '@hancrafted/kernel';
import { moduleScopedArgv } from './packages/cli/lib/argv/module-flags.pure.ts';
import { run } from './packages/cli/lib/run/invocation-run.impure.ts';

export function createMarkdownCommand(): Command {
  return {
    name: 'markdown',
    summary: 'Check and query a markdown knowledge base against its config',
    run: async (argv, io) => {
      const { stdout, stderr, code } = run(moduleScopedArgv(argv));
      if (stdout !== '') io.out(stdout);
      if (stderr !== '') io.err(stderr);
      return code;
    },
  };
}
