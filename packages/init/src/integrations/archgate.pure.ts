import type { Action, Integration } from '../plan/plan.types.ts';

const ARCHGATE_VERSION = '~0.62.0';

const ARCHGATE_DEP = `archgate@${ARCHGATE_VERSION}`;

export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',

  plan(ctx) {
    const { desired } = ctx.bundle.packs;
    const config = { domains: { ...desired.domains }, baseBranch: `origin/${ctx.facts.defaultBranch}` };
    const files = desired.files.map((file): Action => ({
      kind: 'writeFile',
      path: file.path,
      contents: file.text,
      overwrite: true,
    }));
    const links = desired.links.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target }));
    return [
      { kind: 'installDeps', dev: [ARCHGATE_DEP] },
      { kind: 'mergeJson', path: '.archgate/config.json', patch: config },
      { kind: 'retireAdrs', policy: desired.retire },
      ...files,
      ...links,
    ];
  },
};
