import type { Command } from '@hancrafted/kernel';

import { runAdr } from './command/adr-command.impure.ts';
import { HELP, parseArgs, USAGE } from './command/args.pure.ts';
import type { AdrPorts } from './command/session.types.ts';
import type { AdrCommandSettings } from './sync/adr-settings.types.ts';

export { releasedAssets } from './catalog/catalog.impure.ts';
export type { AdrPorts } from './command/session.types.ts';
export { ADR_SECTION } from './sync/adr-section.pure.ts';
export type { AdrCommandSettings, AdrSettings, ConfigText } from './sync/adr-settings.types.ts';

export function createAdrCommand(ports: AdrPorts, settings: AdrCommandSettings): Command {
  return {
    name: 'adr',
    summary: 'Sync the shipped ADR packs into a project and check it against its ADRs',
    run: async (argv, io, { root: cwd }) => {
      const args = parseArgs(argv);
      if (args.kind === 'help') {
        io.out(HELP);
        return 'succeeded';
      }
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 'invalidCall';
      }
      return runAdr(args, { ports, cwd, io, settings });
    },
  };
}
