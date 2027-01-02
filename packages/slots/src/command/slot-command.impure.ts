import { dirname, isAbsolute } from 'node:path';

import type { AbsolutePath, Command, Fs, Io, Ports, Outcome } from '@hancrafted/kernel';

import { brokenSlotLines, slotChoicesOf, slotProfileOf } from '../settings/slot-profile.pure.ts';
import type { UserSettings } from '../settings/slot-profile.types.ts';
import { parseArgs, USAGE } from './args.pure.ts';
import type { SlotCommandSettings, SlotInit, SlotPreview } from './slot-command.types.ts';

type SlotPorts = Pick<Ports, 'fs' | 'machine'>;

interface Run {
  readonly fs: Fs;
  readonly settings: SlotCommandSettings;
  readonly io: Io;
}

interface Chosen {
  readonly name: string;
  readonly preview: SlotPreview | undefined;
}

interface Change {
  readonly changed: string;
  readonly preview: SlotPreview | undefined;
}

const PREVIEW_WORDS: Readonly<Record<SlotPreview, string>> = { '--check': 'Preview', '--dry-run': 'Dry run' };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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

function isUnchanged(fs: Fs, { path, text }: UserSettings): boolean {
  const now = fs.read(path);
  return (now.kind === 'text' ? now.text : undefined) === text;
}

function save(run: Run, user: UserSettings, text: string): Outcome {
  const { fs, io } = run;
  const { path: file } = user;
  if (!isUnchanged(fs, user)) {
    return fail(run, `${file} changed after this command read it; run the command again`, 'environmentFailed');
  }
  try {
    const target = writeTarget(fs, file);
    fs.makeDirectory(dirname(target) as AbsolutePath, false);
    fs.write(target, text);
  } catch (error) {
    return fail(run, `cannot write ${file}: ${messageOf(error)}`, 'environmentFailed');
  }
  io.out(`wrote ${file}\n`);
  return 'succeeded';
}

function textWith(run: Run, { path, text = '' }: UserSettings, name: string) {
  try {
    return { kind: 'changed' as const, text: run.settings.editConfig(text, ['slots', 'profile'], name) };
  } catch (error) {
    const outcome = fail(run, `${path}: ${messageOf(error)}. Nothing was changed.`, 'invalidCall');
    return { kind: 'refused' as const, outcome };
  }
}

function change(run: Run, user: UserSettings, { changed, preview }: Change): Outcome {
  const { io } = run;
  const { path, text } = user;
  if (changed === text) {
    io.out(`${path} already names this profile; nothing was changed.\n`);
    return 'succeeded';
  }
  if (preview === undefined) return save(run, user, changed);
  io.out(`would write ${path}\n`);
  return preview === '--check' ? 'answeredNo' : 'succeeded';
}

function report({ settings, io }: Run, numbers: string, { name, preview }: Chosen): void {
  io.out(`slot profile: ${name}: ${numbers}\n`);
  if (settings.override) io.out(`HANCRAFTED_SLOT_PROFILE is "${settings.override}" and overrides the file.\n`);
  if (preview !== undefined) io.out(`${PREVIEW_WORDS[preview]}: nothing was changed.\n`);
}

function usableSettings(run: Run): UserSettings | Outcome {
  const user = run.settings.userSettings();
  const lines = user.kind === 'unreadable' ? user.lines : brokenSlotLines(user);
  return lines.length === 0 ? user : fail(run, `${lines.join('\n')}; the file is left unchanged`, 'invalidCall');
}

function apply(run: Run, chosen: Chosen): Outcome {
  const user = usableSettings(run);
  if (typeof user === 'string') return user;
  const choices = slotChoicesOf(user.value);
  const profile = choices.find(({ name }) => name === chosen.name);
  if (profile === undefined) {
    const known = choices.map(({ name }) => name).join(', ');
    return fail(run, `${JSON.stringify(chosen.name)} is not a slot profile; known: ${known}`, 'invalidCall');
  }
  const changed = textWith(run, user, chosen.name);
  if (changed.kind === 'refused') return changed.outcome;
  const outcome = change(run, user, { changed: changed.text, preview: chosen.preview });
  if (outcome !== 'environmentFailed') report(run, profile.numbers, chosen);
  return outcome;
}

async function init(run: Run, { profile, preview }: SlotInit, interactive: boolean): Promise<Outcome> {
  if (profile !== undefined) return apply(run, { name: profile, preview });
  if (!interactive) return fail(run, 'there is no terminal to ask in; pass --profile=<name>', 'invalidCall');
  const offered = usableSettings(run);
  if (typeof offered === 'string') return offered;
  const current = slotProfileOf(offered.value, undefined).name;
  const name = await run.settings.ask(slotChoicesOf(offered.value), current);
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
