import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Support } from '../../../../tooling/acceptance/cases.ts';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';

const CONFIG = 'hancrafted.config.yaml';

interface Written {
  readonly init: { readonly integrations: readonly string[] };
  readonly markdown?: { readonly frontmatter: { readonly rules: readonly unknown[] } };
}

function summaryOf(project: string): Tree {
  const file = join(project, CONFIG);
  if (!existsSync(file)) return {};
  const { init, markdown } = parse(readFileSync(file, 'utf8')) as Written;
  const rules = markdown?.frontmatter.rules ?? [];
  const answer = rules.length > 0 ? 'yes' : 'no';
  return { [CONFIG]: `integrations: ${init.integrations.join(', ')}\nrules for documents: ${answer}\n` };
}

export const withConfigSummary = (support: Support): Support => ({
  ...support,
  observe: (project) => ({ ...support.observe?.(project), ...summaryOf(project) }),
});
