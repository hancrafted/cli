import { dirname, isAbsolute } from 'node:path';
import type { AbsolutePath, Command, Fs, Io, Outcome, Ports } from '@hancrafted/kernel';
import { parseArgs, USAGE } from './args.pure.ts';
import type { SlotCommandSettings, SlotInit, SlotPreview } from './slot-command.types.ts';
import { slotChoicesOf, userSettingsOf } from '../settings/slot-profile.pure.ts';

type SlotPorts = Pick<Ports, 'fs' | 'machine'>;
type Usable = Extract<ReturnType<typeof slotChoicesOf>, { kind: 'usable' }>;

interface Run {
  readonly fs: Fs;
  readonly settings: SlotCommandSettings;
  readonly io: Io;
}

interface Chosen {
  readonly name: string;
  readonly preview: SlotPreview | undefined;
}

const PREVIEW_WORDS: Readonly<Record<SlotPreview, string>> = { '--check': 'Preview', '--dry-run': 'Dry run' };

function fail({ io }: Run, message: string, outcome: Outcome): Outcome {
  io.err(`slot init: ${message}\n`);
  return outcome;
}

function writeTarget(fs: Fs, file: AbsolutePath): AbsolutePath {
  let target = file;
  for (let link = fs.readLink(target); link !== undefined; link = fs.readLink(target)) {
    const unresolved = isAbsolute(link) ? link : `${dirname(target)}/${link}`;
    target = unresolved as AbsolutePath;
  }
  return target;
}

function save(run: Run, values: Readonly<Record<string, unknown>>): Outcome {
  const { fs, settings, io } = run;
  try {
    const target = writeTarget(fs, settings.file);
    fs.makeDirectory(dirname(target) as AbsolutePath, false);
    fs.write(target, `${JSON.stringify(values, null, 2)}\n`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(run, `cannot write ${settings.file}: ${reason}`, 'environmentFailed');
  }
  io.out(`wrote ${settings.file}\n`);
  return 'succeeded';
}

function change(run: Run, { values }: Usable, { name, preview }: Chosen): Outcome {
  const { settings, io } = run;
  if (values.slotProfile === name) {
    io.out(`${settings.file} already names this profile; nothing was changed.\n`);
    return 'succeeded';
  }
  if (preview === undefined) return save(run, { ...values, slotProfile: name });
  io.out(`would write ${settings.file}\n`);
  return preview === '--check' ? 'answeredNo' : 'succeeded';
}

function report({ settings, io }: Run, numbers: string, { name, preview }: Chosen): void {
  io.out(`slot profile: ${name}: ${numbers}\n`);
  if (settings.override) io.out(`HANCRAFTED_SLOT_PROFILE is "${settings.override}" and overrides the file.\n`);
  if (preview !== undefined) io.out(`${PREVIEW_WORDS[preview]}: nothing was changed.\n`);
}

function usableChoices(run: Run): Usable | Outcome {
  const { file } = run.settings;
  const read = run.fs.read(file);
  const choices = slotChoicesOf(userSettingsOf(file, read));
  if (choices.kind === 'usable') return choices;
  const outcome = read.kind === 'failed' ? 'environmentFailed' : 'invalidCall';
  return fail(run, `${file} is left unchanged: ${choices.reason}`, outcome);
}

function apply(run: Run, chosen: Chosen): Outcome {
  const choices = usableChoices(run);
  if (typeof choices === 'string') return choices;
  const { name } = chosen;
  const profile = choices.profiles.find((candidate) => candidate.name === name);
  if (profile === undefined) {
    const known = choices.profiles.map((candidate) => candidate.name).join(', ');
    return fail(run, `${JSON.stringify(name)} is not a slot profile; known: ${known}`, 'invalidCall');
  }
  const outcome = change(run, choices, chosen);
  if (outcome !== 'environmentFailed') report(run, profile.numbers, chosen);
  return outcome;
}

async function init(run: Run, { profile, preview }: SlotInit, interactive: boolean): Promise<Outcome> {
  if (profile !== undefined) return apply(run, { name: profile, preview });
  if (!interactive) return fail(run, 'there is no terminal to ask in; pass --profile=<name>', 'invalidCall');
  const offered = usableChoices(run);
  if (typeof offered === 'string') return offered;
  const name = await run.settings.ask(offered.profiles, offered.current);
  return name === undefined ? 'succeeded' : apply(run, { name, preview });
}

export function createSlotCommand({ fs, machine }: SlotPorts, settings: SlotCommandSettings): Command {
  return {
    name: 'slot',
    summary: 'Show the CPU slot pool and choose your slot profile',
    run: async (argv, io) => {
      const args = parseArgs(argv);
      if (args.kind === 'init') return init({ fs, settings, io }, args, machine.interactive);
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 'invalidCall';
      }
      io.out(args.kind === 'help' ? `${USAGE}\n` : `${settings.status().join('\n')}\n`);
      return 'succeeded';
    },
  };
}
