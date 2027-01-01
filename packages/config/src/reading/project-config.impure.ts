import { configPathOf } from './config-file.pure.ts';
import { resolveConfig } from './project-config.pure.ts';
import type { AnySection, ProjectConfigReader } from './reading.types.ts';

export function createConfig<const Sections extends readonly AnySection[]>(
  sections: Sections,
): ProjectConfigReader<Sections> {
  return {
    read: async (place, readAt) => resolveConfig(sections, place, await readAt(configPathOf(place))),
  };
}
