import type { FsRead } from '@hancrafted/kernel';

import { defaultValues } from './check-sections.pure.ts';
import { configPathOf, layerOf } from './config-file.pure.ts';
import { filledFrom } from './older-sections.pure.ts';
import { resolvedFrom, withOwn } from './project-config.pure.ts';
import type { AnySection, ConfigReading, OlderSections, ProjectConfigReader, ResolvedConfig } from './reading.types.ts';

interface Source {
  readonly file: string | undefined;
  readonly content: FsRead;
  readonly older: OlderSections | undefined;
}

function readingOf<const Sections extends readonly AnySection[]>(
  { file, content, older }: Source,
  sections: Sections,
): ConfigReading<ResolvedConfig<Sections>> {
  const layer = file === undefined ? undefined : layerOf(file, content);
  if (layer !== undefined && 'faults' in layer) return { kind: 'refused', ...layer };
  const answer = resolvedFrom(filledFrom(older, layer), sections);
  return 'faults' in answer ? { kind: 'refused', ...answer } : { kind: 'resolved', file, ...answer };
}

export function createConfig<const Sections extends readonly AnySection[]>(
  sections: Sections,
): ProjectConfigReader<Sections> {
  defaultValues(withOwn(sections));
  return {
    read: async (named, readAt, older) => {
      const path = configPathOf(named);
      const content = await readAt(path);
      const file = content.kind === 'missing' && named === undefined ? undefined : path;
      return readingOf({ file, content, older }, sections);
    },
  };
}
