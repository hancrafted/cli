import type { Command } from '@hancrafted/kernel';
import { parseArgs, USAGE } from './command/args.pure.ts';
import { runAdr } from './command/adr-command.impure.ts';
import type { AdrPorts } from './command/session.types.ts';

export type { AdrPorts } from './command/session.types.ts';

export function createAdrCommand(ports: AdrPorts): Command {
  return {
    name: 'adr',
    summary: 'Sync the shipped ADR packs into a project and check it against its ADRs',
    run: async (argv, io, cwd) => {
      const args = parseArgs(argv);
      if (args.kind === 'help') {
        io.out(`${USAGE}\n`);
        return 0;
      }
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 2;
      }
      return runAdr(args, { ports, cwd, io });
    },
  };
}
