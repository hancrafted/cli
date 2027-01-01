import { defaultValues } from './check-sections.pure.ts';
import { configPathOf, layerOf } from './config-file.pure.ts';
import { resolvedFrom, withOwn } from './project-config.pure.ts';
import type { AnySection, ProjectConfigReader, ResolvedConfig } from './reading.types.ts';

export function createConfig<const Sections extends readonly AnySection[]>(
  sections: Sections,
): ProjectConfigReader<Sections> {
  const defaults = defaultValues(withOwn(sections)) as ResolvedConfig<Sections>;
  return {
    read: async (named, readAt) => {
      const file = configPathOf(named);
      const content = await readAt(file);
      if (content.kind === 'missing' && named === undefined) {
        return { kind: 'resolved', file: undefined, value: defaults };
      }
      const layer = layerOf(file, content);
      if ('faults' in layer) return { kind: 'refused', ...layer };
      const answer = resolvedFrom(layer, sections);
      return 'faults' in answer ? { kind: 'refused', ...answer } : { kind: 'resolved', file, ...answer };
    },
  };
}
