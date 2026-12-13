import { PROGRAM } from '../argv/usage.pure.ts';

export function unreadableGovernedFile(path: string): string {
  return [
    `${PROGRAM}: cannot read ${path} — the config governs it, so this corpus has no verdict.`,
    ``,
    `A governed file that will not open has no verdict of its own, and a report`,
    `that left it out would read as a clean one. Refusing is the only answer that`,
    `cannot be quietly wrong.`,
    ``,
  ].join('\n');
}
