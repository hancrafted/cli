import type { MachineNames } from '@hancrafted/kernel';

const SHORTEST_NAME = 3;

const PART_OF_A_WORD = String.raw`[\p{L}\p{N}]`;

const STARTS_AS_A_WORD = new RegExp(`^${PART_OF_A_WORD}`, 'u');

const WHERE_SOMETHING_UNSEEN_STOOD = String.raw`[ \u0000]*`;

const literal = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);

function replaced(text: string, name: string, placeholder: string): string {
  if (name.length < SHORTEST_NAME) return text;
  const before = STARTS_AS_A_WORD.test(name) ? `(?<!${PART_OF_A_WORD})` : '';
  const characters = Array.from(name, literal).join(WHERE_SOMETHING_UNSEEN_STOOD);
  return text.replace(new RegExp(`${before}${characters}(?!${PART_OF_A_WORD})`, 'giu'), placeholder);
}

export function withoutNames(text: string, { homes, host, user }: MachineNames): string {
  const names: readonly (readonly [string, string])[] = [
    ...homes.map((home) => [home, '<home>'] as const),
    [host, '<host>'],
    [host.split('.')[0] ?? '', '<host>'],
    [user, '<user>'],
  ];
  return names.reduce((rest, [name, placeholder]) => replaced(rest, name, placeholder), text);
}
