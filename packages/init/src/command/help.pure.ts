import { registry } from '../plan/registry.pure.ts';
import { USAGE } from './args.pure.ts';

const INSTALLS = registry.map((integration) => `  ${integration.label}`).join('\n');

export const HELP = `${USAGE}

init --yes installs every integration below with no questions, into the project at the current folder:
${INSTALLS}

ADR packs
  init --yes installs the core ADR pack only and writes "adr.packs": [] to hancrafted.config.yaml.
  An optional pack (hmod or evl) is chosen afterwards with hancrafted adr sync --pack <id>. That records it under "adr.packs" in
  hancrafted.config.yaml, and every later hancrafted adr sync keeps the packs that list names.
  hancrafted adr packs list shows every pack and its ADRs.

--dry-run prints the plan and writes nothing. init render <out-dir> renders the harness into a folder.

On a project that already has files, init judges the plan with the rules update uses (a base of nothing: every differing file is a
conflict). Each conflict prints with its diff, nothing is written, and the exit code is 1.
  --check               previews with no prompt, on any tree, writes nothing; exits 1 on a conflict
  --integrations=<ids>  installs only these integrations, with no prompt (the sub-options take their defaults)
  --keep=<path>,...     keeps what the project has at these tool-owned paths and records it as kept; init then writes through
                        update's writer, which runs no command (no npx husky, no drive setup,
                        no git config core.commentChar) and lists each one it skipped
With husky, a core.hooksPath this repository sets to a folder other than .husky/_ in the folder init runs in is a conflict;
one from the global or system git config gets a note. In a folder below the repository root, husky runs from the root
(prepare is "cd .. && husky <folder>/.husky"), and a root that already runs husky is a conflict. With skills, a
core.commentChar or core.commentString this repository sets is a conflict when git reads it last and its value starts
with #. A .hancrafted/manifest.json stops init: run
hancrafted update.

`;
