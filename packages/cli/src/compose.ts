import type { Command, CommandName, Ports } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { createVerifyCommand } from '@hancrafted/verify';
import { unboundedPool } from './unbounded-pool.impure.ts';

type Factories = { readonly [Name in CommandName]: (ports: Ports) => Command & { readonly name: Name } };

const FACTORIES: Factories = {
  markdown: () => ({ ...createMarkdownCommand(), name: 'markdown' }),
  verify: (ports) => ({ ...createVerifyCommand({ ...ports, slots: unboundedPool(ports) }), name: 'verify' }),
};

export function compose(ports: Ports): readonly Command[] {
  return Object.values(FACTORIES).map((create) => create(ports));
}
