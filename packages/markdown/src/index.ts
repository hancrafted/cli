import type { Command } from '@hancrafted/kernel';
import { moduleScopedArgv } from './packages/cli/lib/argv/module-flags.pure.ts';
import { assessHook } from './packages/cli/lib/run/assess-hook.impure.ts';
import { run } from './packages/cli/lib/run/invocation-run.impure.ts';

export function createMarkdownCommand(): Command {
  return {
    name: 'markdown',
    summary: 'Check and query a markdown knowledge base against its config',
    run: async (argv, io, cwd) => {
      if (argv.length === 2 && argv[0] === 'assess' && argv[1] === '--hook') {
        const out = assessHook(await io.readStdin(), cwd);
        if (out !== '') io.out(out);
        return 0;
      }
      const { stdout, stderr, code } = run(moduleScopedArgv(argv), cwd);
      if (stdout !== '') io.out(stdout);
      if (stderr !== '') io.err(stderr);
      return code;
    },
  };
}
