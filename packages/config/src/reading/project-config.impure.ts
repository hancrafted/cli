import type { FsRead } from '@hancrafted/kernel';

import { defaultValues } from './check-sections.pure.ts';
import { configPathOf, layerOf } from './config-file.pure.ts';
import { OLD_FILES, refusalOf } from './old-files.pure.ts';
import { resolvedFrom, withOwn } from './project-config.pure.ts';
import type {
  AnySection,
  ConfigLayer,
  ConfigReading,
  ProjectConfigReader,
  ReadAt,
  ResolvedConfig,
} from './reading.types.ts';

const NOTHING: ConfigLayer = { values: {}, placeOf: (key) => ({ file: '', line: 1, key }) };

function readingOf<const Sections extends readonly AnySection[]>(
  file: string | undefined,
  content: FsRead,
  sections: Sections,
): ConfigReading<ResolvedConfig<Sections>> {
  const layer = file === undefined ? NOTHING : layerOf(file, content);
  if ('faults' in layer) return { kind: 'refused', ...layer };
  const answer = resolvedFrom(layer, sections);
  return 'faults' in answer ? { kind: 'refused', ...answer } : { kind: 'resolved', file, ...answer };
}

async function oldFilesAt(readAt: ReadAt): Promise<readonly string[]> {
  const contents = await Promise.all(OLD_FILES.map(readAt));
  return OLD_FILES.filter((_, index) => contents[index].kind !== 'missing');
}

export function createConfig<const Sections extends readonly AnySection[]>(
  sections: Sections,
): ProjectConfigReader<Sections> {
  defaultValues(withOwn(sections));
  return {
    read: async (named, readAt, oldFiles = 'refused') => {
      const path = configPathOf(named);
      const content = await readAt(path);
      const isAbsent = content.kind === 'missing' && named === undefined;
      const old = isAbsent && oldFiles === 'refused' ? await oldFilesAt(readAt) : [];
      return old.length > 0
        ? { kind: 'refused', ...refusalOf(old) }
        : readingOf(isAbsent ? undefined : path, content, sections);
    },
  };
}
