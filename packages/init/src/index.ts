import type { Command } from '@hancrafted/kernel';
import { parseArgs, USAGE } from './command/args.pure.ts';
import { HELP } from './command/help.pure.ts';
import { runInit } from './command/init-command.impure.ts';
import type { InitPorts, InitSetup } from './command/session.types.ts';
import { renderCommand } from './render/render.impure.ts';
export type { InitPorts, InitSetup } from './command/session.types.ts';

export function createInitCommand(ports: InitPorts, { version }: InitSetup): Command {
  return {
    name: 'init',
    summary: 'Install the harness into a new project, or render it into a folder',
    run: async (argv, io, cwd) => {
      const args = parseArgs(argv);
      const session = { ports, cwd, io, version };
      if (args.kind === 'help') {
        io.out(HELP);
        return 0;
      }
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 2;
      }
      return args.kind === 'render' ? renderCommand(args.rest, session) : runInit(args, session);
    },
  };
}
