export interface RenderArgs {
  out: string;
  packs: string[];
}

export const RENDER_USAGE = 'usage: hancrafted init render <out-dir> [--packs <pack>[,<pack>...]]';

export function parseRenderArgs(args: readonly string[]): RenderArgs | undefined {
  const packsAt = args.indexOf('--packs');
  const packs = packsAt === -1 ? [] : (args[packsAt + 1] ?? '').split(',').filter(Boolean);
  const positional = args.filter((arg, index) => !arg.startsWith('--') && (packsAt === -1 || index !== packsAt + 1));
  if (positional.length !== 1 || (packsAt !== -1 && packs.length === 0)) return undefined;
  return { out: positional[0], packs };
}
