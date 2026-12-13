import type { Change } from '@hancrafted/adr/contract';
import type { Action, Integration, JsonObject } from '../plan/plan.types.ts';

const ARCHGATE_VERSION = '~0.62.0';

const ARCHGATE_DEP = `archgate@${ARCHGATE_VERSION}`;

const CONFIG_PATH = '.archgate/config.json';

const ACTION_OF: { [K in Change['kind']]: (change: Extract<Change, { kind: K }>) => Action } = {
  write: (change) => ({ kind: 'writeFile', path: change.path, contents: change.text, overwrite: true }),
  config: (change) => ({ kind: 'mergeJson', path: change.path, patch: JSON.parse(change.text) as JsonObject }),
  delete: (change) => ({ kind: 'remove', path: change.path }),
  unlink: (change) => ({ kind: 'remove', path: change.path }),
  link: (change) => ({ kind: 'symlink', path: change.path, target: change.target }),
};

const actionOf = (change: Change): Action => (ACTION_OF[change.kind] as (change: Change) => Action)(change);

export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',

  plan(ctx) {
    const baseBranch = `origin/${ctx.facts.defaultBranch}`;
    const { changes, conflicts } = ctx.bundle.adrSync;
    const blocked = new Set(conflicts.map((conflict) => conflict.path));
    const linksInTheWay = ctx.bundle.packs.desired.links.filter((link) => blocked.has(link.path));
    return [
      { kind: 'installDeps', dev: [ARCHGATE_DEP] },
      ...changes.map(actionOf),
      ...linksInTheWay.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target })),
      { kind: 'mergeJson', path: CONFIG_PATH, patch: { baseBranch } },
    ];
  },
};
