import { MARKER_REGISTRY } from './comment-markers.pure.ts';
import { namesIn, readRepositoryFile } from './repository.impure.ts';

const ADR_FOLDER = '.archgate/adrs';
const ADR_FILE = `${ADR_FOLDER}/HCODE-003-comments.md`;
const REGISTRY_HEADER = /^\|\s*Marker\s*\|\s*Read by\s*\|/;
const QUOTED = /`([^`]+)`/g;

const comparedRoots = new Set<string>();

function documentedMarkers(markdown: string): readonly string[] {
  const lines = markdown.split('\n').map((line) => line.trim());
  const table = lines.slice(lines.findIndex((line) => REGISTRY_HEADER.test(line)) + 2);
  const end = table.findIndex((line) => !line.startsWith('|'));
  const rows = end === -1 ? table : table.slice(0, end);
  return rows.flatMap((row) => [...(row.split('|')[1] ?? '').matchAll(QUOTED)].map(([, marker]) => marker));
}

const listed = (markers: readonly string[]): string => markers.map((marker) => `\`${marker}\``).join(', ') || 'none';

export function registryProblem(root: string): string | undefined {
  if (comparedRoots.has(root)) return undefined;
  comparedRoots.add(root);
  const adr = readRepositoryFile(root, ADR_FILE);
  if (adr === undefined) {
    return namesIn(root, ADR_FOLDER).length === 0
      ? undefined
      : `${ADR_FILE} does not exist, so nothing says which comments are markers. Run 'hancrafted adr sync' (HCODE-003 [no-comments]).`;
  }
  const documented = documentedMarkers(adr);
  const missing = MARKER_REGISTRY.filter((marker) => !documented.includes(marker));
  const extra = documented.filter((marker) => !MARKER_REGISTRY.includes(marker));
  if (missing.length + extra.length === 0) return undefined;
  return `The marker registry table in ${ADR_FILE} and the rule's registry differ — missing from the ADR table: ${listed(missing)}; missing from the rule: ${listed(extra)}. Change both together (HCODE-003 [no-comments]).`;
}
