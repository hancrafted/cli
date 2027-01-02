import { UPDATE_USAGE } from './args.pure.ts';

export const UPDATE_HELP = `${UPDATE_USAGE}

update re-plans the harness init made, with this binary and the setup choices saved in hancrafted.config.yaml, and brings the repo up to it.
  replace  a tool file, block, script or link that is still what hancrafted last wrote
  create   a part that is missing and was never written
  delete   a part this binary no longer ships and that is still what hancrafted wrote
  offer    a seed you never edited whose template changed; shown with its diff, written only with --force
  conflict a part you edited or deleted; shown with its diff, refused without --force

--adopt is for a repo with a hand-written hancrafted.config.yaml and no .hancrafted/manifest.json. It takes no base from git. A bare --adopt
reports each part as match, differs or missing and writes nothing; --adopt with --keep=<path> or --force records the manifest, and
every later update is a plain update.
Nothing is written while any conflict stands. A seed you edited is never written, not even with --force.
--check reports and writes nothing, on any tree; it exits 1 when update would write something.
--force takes every refused change, or only the paths named. --keep=<path> records a tool file as yours, so update skips it;
--force=<path> takes it back.
update needs a clean git tree to write; a failed update puts the tree back.
Exit codes: 0 in sync or applied, 1 drift under --check or a refusal, 2 usage or an unreadable repo, 3 environment failure.
`;
