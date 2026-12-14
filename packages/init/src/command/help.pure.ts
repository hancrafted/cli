import { registry } from '../plan/registry.pure.ts';
import { USAGE } from './args.pure.ts';

const INSTALLS = registry.map((integration) => `  ${integration.label}`).join('\n');

export const HELP = `${USAGE}

init --yes installs every integration below with no questions, into the project at the current folder:
${INSTALLS}

ADR packs
  init --yes installs the core ADR pack only and writes "adrPacks": [] to harness.config.json.
  An optional pack (hmod) is chosen afterwards with hancrafted adr sync --pack <id>. That records it under "adrPacks" in
  harness.config.json, and every later hancrafted adr sync keeps the packs that list names.
  hancrafted adr packs list shows every pack and its ADRs.

--dry-run prints the plan and writes nothing. init render <out-dir> renders the harness into a folder.
`;
