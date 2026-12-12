import type { Command } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';

export function compose(): readonly Command[] {
  return [createMarkdownCommand()] satisfies readonly Command[];
}
