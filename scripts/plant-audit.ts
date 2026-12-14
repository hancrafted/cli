const LIBRARY_HELPERS = new Set(['plant', 'swap', 'plantswap', 'edit', 'retired']);
const LIBRARY_PREFIX = 'plant_';
const DEFINITION = /^\s*(?:function\s+([\w:-]+)\s*(?:\(\s*\))?|([\w:-]+)\s*\(\s*\))\s*(?:\{|$)/;
const BODY_END = /^\s*\}\s*;?\s*$/;
const EDITS_IN_PLACE = /\bpython3?\b|\bperl\b|\bruby\b|\bsed\s+(?:-\S+\s+)*-i\b|writeFileSync/;
const SOURCES_LIBRARY = /^\s*(?:\.|source)\s+"?\S*lib\/plant\.sh"?\s*$/m;
const SOURCES_SHARED_HELPER = /^\. "\$AUDIT_DIR\/lib\/plant\.sh"$/m;
const ENTERS_OWN_FOLDER = /^cd "\$AUDIT_DIR\/\.\." \|\| exit 9$/m;
const UNSETS_FUNCTION = /(?:^|[\s;&|(])unset\s+(?:-[a-z]+\s+)*-[a-z]*f/;
const ALIAS = /(?:^|[\s;&|(])alias\s+([\w:-]+)=/;
const TABLE_VERDICTS: ReadonlyArray<readonly [string, string]> = [
  ['MISSING-TARGET', 'a plant whose target is missing'],
  ['PLANT-MISSING', 'a plant whose target is missing'],
  ['TARGET-MISSING', 'a plant whose target is missing'],
  ['LEAKED', 'a plant whose revert left the tree dirty'],
];

interface Definition {
  name: string;
  body: string;
}

const isLibraryName = (name: string): boolean => LIBRARY_HELPERS.has(name) || name.startsWith(LIBRARY_PREFIX);

function definitionsOf(lines: readonly string[]): Definition[] {
  return lines.flatMap((line, index) => {
    const match = DEFINITION.exec(line);
    const name = match?.[1] ?? match?.[2];
    if (name === undefined) return [];
    const closes = line.trimEnd().endsWith('}');
    const end = closes ? index : lines.findIndex((candidate, at) => at > index && BODY_END.test(candidate));
    return [{ name, body: lines.slice(index, end === -1 ? lines.length : end + 1).join('\n') }];
  });
}

function definitionFault({ name, body }: Definition): string | undefined {
  if (name.startsWith(LIBRARY_PREFIX)) return `overrides ${name} from .audit/lib/plant.sh`;
  if (LIBRARY_HELPERS.has(name)) return `defines its own ${name} helper; source .audit/lib/plant.sh instead`;
  if (EDITS_IN_PLACE.test(body))
    return `defines ${name}, which edits files itself; plant through plant or plantswap instead`;
  return undefined;
}

function lineFaults(line: string): string[] {
  const faults: string[] = [];
  if (UNSETS_FUNCTION.test(line)) faults.push(`unsets a function with unset -f: ${line.trim()}`);
  const alias = ALIAS.exec(line)?.[1];
  if (alias !== undefined) faults.push(`defines the alias ${alias}; call the helpers of .audit/lib/plant.sh by name`);
  return faults;
}

export function isPlantScript(name: string, text: string): boolean {
  const lines = text.split('\n');
  return (
    name.endsWith('planted-reds.sh') ||
    SOURCES_LIBRARY.test(text) ||
    definitionsOf(lines).some((definition) => isLibraryName(definition.name))
  );
}

export function plantScriptFaults(name: string, text: string): string[] {
  if (!isPlantScript(name, text)) return [];
  const lines = text.split('\n');
  const faults = [
    ...definitionsOf(lines).flatMap((definition) => definitionFault(definition) ?? []),
    ...lines.flatMap(lineFaults),
  ];
  if (!SOURCES_SHARED_HELPER.test(text)) faults.push('does not source .audit/lib/plant.sh');
  if (!ENTERS_OWN_FOLDER.test(text)) faults.push('does not cd relative to its own location');
  return faults;
}

export function plantTableFaults(text: string): string[] {
  return text.split('\n').flatMap((row, index) => {
    const cells = row.split('\t');
    const reason = TABLE_VERDICTS.find(([verdict]) => cells.some((cell) => cell.startsWith(verdict)))?.[1];
    return reason === undefined ? [] : [`row ${index + 1} holds ${reason}`];
  });
}
