import type { Command, CommandName } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';

const FACTORIES: { readonly [Name in CommandName]: () => Command & { readonly name: Name } } = {
  markdown: () => ({ ...createMarkdownCommand(), name: 'markdown' }),
};

export function compose(): readonly Command[] {
  return Object.values(FACTORIES).map((create) => create());
}
