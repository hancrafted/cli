import type { SlotArgs, SlotPreview } from './slot-command.types.ts';

export const USAGE = 'usage: hancrafted slot [init [--profile=<name>] [--check | --dry-run]]';

const HELP_FLAGS: readonly string[] = ['--help', '-h'];
const PREVIEW_FLAGS: readonly string[] = ['--check', '--dry-run'];
const PROFILE_FLAG = '--profile=';
const USAGE_ARGS: SlotArgs = { kind: 'usage' };

function initOf(flags: readonly string[]): SlotArgs {
  const profiles = flags.filter((flag) => flag.startsWith(PROFILE_FLAG));
  const previews = flags.filter((flag) => PREVIEW_FLAGS.includes(flag));
  const known = profiles.length + previews.length === flags.length;
  if (!known || profiles.length > 1 || previews.length > 1) return USAGE_ARGS;
  const preview = previews[0] as SlotPreview | undefined;
  return { kind: 'init', profile: profiles[0]?.slice(PROFILE_FLAG.length), preview };
}

export function parseArgs(argv: readonly string[]): SlotArgs {
  if (argv.some((arg) => HELP_FLAGS.includes(arg))) return { kind: 'help' };
  const [first, ...flags] = argv;
  if (first === undefined) return { kind: 'status' };
  return first === 'init' ? initOf(flags) : USAGE_ARGS;
}
