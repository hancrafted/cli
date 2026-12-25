import type { Command } from '@hancrafted/kernel';
import { parseArgs, USAGE } from './command/args.pure.ts';
import { describeSnapshot } from './command/describe-snapshot.pure.ts';
import { runSkippable, runVerify } from './command/verify-command.impure.ts';
import type { VerifyPorts, VerifySettings } from './schedule/schedule.types.ts';
import { runMutation } from './mutation/mutation.impure.ts';

export type { VerifyPorts, VerifySettings } from './schedule/schedule.types.ts';

export function createVerifyCommand(ports: VerifyPorts, settings: VerifySettings = {}): Command {
  const { stepSizes, statusNotes = [] } = settings;
  return {
    name: 'verify',
    summary: 'Run the repository gate plans under CPU leases',
    run: async (argv, io, cwd) => {
      const args = parseArgs(argv);
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 2;
      }
      if (args.kind === 'help') {
        io.out(`${USAGE}\n`);
        return 0;
      }
      if (args.kind === 'status') {
        io.out(`${[...describeSnapshot(ports.slots.snapshot()), ...statusNotes].join('\n')}\n`);
        return 0;
      }
      if (args.kind === 'mutation') return runMutation(args.gate, { ports, pool: ports.slots, cwd, io, stepSizes });
      if (args.kind === 'skippable') return runSkippable(args.name, { ports, cwd, io });
      return runVerify(args, { ports, cwd, io, stepSizes });
    },
  };
}
