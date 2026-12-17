import type { Integration } from '../plan/plan.types.ts';

const DEPENDABOT = `# The workflow actions are pinned by commit SHA. hancrafted update bumps them within a major, so Dependabot
# ignores minor and patch releases and opens a pull request only for a new major. A merged bump edits a tool-owned
# workflow, so the next update reports conflict edited on it, which is why that case is rare. npm is left out.
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    ignore:
      - dependency-name: '*'
        update-types:
          - 'version-update:semver-minor'
          - 'version-update:semver-patch'
`;

export const dependabot: Integration = {
  id: 'dependabot',
  label: 'dependabot — weekly pull requests that bump the GitHub Actions pins',

  plan() {
    return [{ kind: 'writeFile', path: '.github/dependabot.yml', contents: DEPENDABOT, overwrite: true }];
  },
};
