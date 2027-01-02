import type { Command, NamedPlaces, Outcome } from '@hancrafted/kernel';

import { wholeArgv } from './lib/argv/whole-argv.pure.ts';
import { dispatch } from './lib/each/dispatch.impure.ts';
import { assessHook } from './lib/run/assess-hook.impure.ts';
import type { MarkdownConfigs } from './lib/run/config-reading.types.ts';
import type { ExitCode } from './lib/run/exit-codes.types.ts';

export type { MarkdownConfigs, MarkdownReading } from './lib/run/config-reading.types.ts';
export { MARKDOWN_SECTION } from './markdown-section.ts';

const OUTCOME_OF: Readonly<Record<ExitCode, Outcome>> = { 0: 'succeeded', 1: 'answeredNo', 2: 'invalidCall' };

const isHook = (argv: readonly string[], named: NamedPlaces): boolean =>
  argv.join(' ') === 'assess --hook' && Object.keys(named).length === 0;

export function createMarkdownCommand(configs: MarkdownConfigs): Command {
  return {
    name: 'markdown',
    summary: 'Check and query a markdown knowledge base against its config',
    run: async (argv, io, { cwd, named }) => {
      if (isHook(argv, named)) {
        const out = await assessHook(await io.readStdin(), cwd, configs);
        if (out !== '') io.out(out);
        return 'succeeded';
      }
      const { stdout, stderr, code } = await dispatch(wholeArgv(argv, named, configs.ofCall?.file), cwd, configs);
      if (stdout !== '') io.out(stdout);
      if (stderr !== '') io.err(stderr);
      return OUTCOME_OF[code];
    },
  };
}
