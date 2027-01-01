import type { Command } from '@hancrafted/kernel';

import { parseArgs, USAGE } from './command/args.pure.ts';
import { runSkippable, runVerify } from './command/verify-command.impure.ts';
import { runMutation } from './mutation/mutation.impure.ts';
import type { VerifyPorts, VerifySettings } from './schedule/schedule.types.ts';

export type { VerifyPorts, VerifySettings } from './schedule/schedule.types.ts';

export function createVerifyCommand(ports: VerifyPorts, settings: VerifySettings = {}): Command {
  const { stepSizes, mayStamp = true, status = () => [] } = settings;
  return {
    name: 'verify',
    summary: 'Run the repository gate plans under CPU leases',
    run: async (argv, io, { root: cwd }) => {
      const args = parseArgs(argv);
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 'invalidCall';
      }
      if (args.kind === 'help') {
        io.out(`${USAGE}\n`);
        return 'succeeded';
      }
      if (args.kind === 'status') {
        io.out(`${status().join('\n')}\n`);
        return 'succeeded';
      }
      if (args.kind === 'mutation') return runMutation(args.gate, { ports, pool: ports.slots, cwd, io, stepSizes });
      if (args.kind === 'skippable') return runSkippable(args.name, { ports, cwd, io });
      return runVerify(args, { ports, cwd, io, stepSizes, mayStamp });
    },
  };
}
