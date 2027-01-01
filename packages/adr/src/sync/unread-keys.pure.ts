import type { Pack } from '../catalog/catalog.types.ts';
import { isRecord } from '../catalog/guards.pure.ts';
import { addEntries } from './lint-advice.pure.ts';
import { PLUGIN_NAME } from './lint-config.pure.ts';
import type { UsableLintConfig } from './lint-config.types.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';

const WRITTEN_BY_INIT = JSON.stringify(['src/**/*.ts']);
const SETTING_BY_KEY = { sourceGlobs: 'governedFiles', jsdocGlobs: 'publicApiFiles' };

type Harness = Readonly<Record<string, unknown>>;

interface Exemption {
  readonly key: string;
  readonly files: readonly unknown[];
  readonly rules: readonly string[];
}

const isFilled = (value: unknown): value is readonly unknown[] => Array.isArray(value) && value.length > 0;

const movedKeys = (harness: Harness): readonly (readonly [string, string])[] =>
  Object.entries(SETTING_BY_KEY).filter(
    ([key]) => isFilled(harness[key]) && JSON.stringify(harness[key]) !== WRITTEN_BY_INIT,
  );

function exemptionsIn({ adrExemptions }: Harness, packs: readonly Pack[], prefix: string): readonly Exemption[] {
  const rules = packs.flatMap(({ lintRules }) => Object.entries(lintRules));
  return Object.entries(isRecord(adrExemptions) ? adrExemptions : {}).flatMap(([id, files]) =>
    isFilled(files) && packs.some(({ adrs }) => adrs.includes(id))
      ? [
          {
            key: `adrExemptions.${id}`,
            files,
            rules: rules.filter(([, adr]) => adr === id).map(([rule]) => `${prefix}/${rule}`),
          },
        ]
      : [],
  );
}

function entriesFor(harness: Harness, moved: ReturnType<typeof movedKeys>, exemptions: readonly Exemption[]) {
  const settings = Object.fromEntries(moved.map(([key, setting]) => [setting, harness[key]]));
  const overrides = exemptions
    .filter(({ rules }) => rules.length > 0)
    .map(({ files, rules }) => ({ files, rules: Object.fromEntries(rules.map((rule) => [rule, 'off'])) }));
  return {
    ...(moved.length > 0 ? { settings: { [PLUGIN_NAME]: settings } } : {}),
    ...(overrides.length > 0 ? { overrides } : {}),
  };
}

export function unreadKeyNotes(packs: readonly Pack[], config: UsableLintConfig, harness: Harness): string[] {
  const moved = movedKeys(harness);
  const exemptions = exemptionsIn(harness, packs, config.pluginName ?? PLUGIN_NAME);
  const keys = [...moved.map(([key]) => key), ...exemptions.map(({ key }) => key)].join(', ');
  if (keys === '') return [];
  const lost = exemptions.filter(({ rules }) => rules.length === 0).map(({ key }) => key);
  const entries = entriesFor(harness, moved, exemptions);
  const unread = `note: no rule reads ${keys} of ${PROJECT_CONFIG} any more.`;
  const unreplaced = lost.length === 0 ? '' : ` Nothing replaces ${lost.join(', ')}.`;
  if (Object.keys(entries).length === 0) return [`${unread}${unreplaced} Delete ${keys} from ${PROJECT_CONFIG}.`];
  const aim = lost.length === 0 ? 'To keep the effect' : 'To keep the effect of the rest';
  return [`${unread}${unreplaced} ${aim}, ${addEntries(config, entries)}\nThen delete ${keys} from ${PROJECT_CONFIG}.`];
}
