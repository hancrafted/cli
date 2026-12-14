import type { Integration } from '../plan/plan.types.ts';

const DEPENDABOT = `# Keeps GitHub Actions pinned to readable major tags current: Dependabot opens a pull request when a newer
# release lands, so a pin never silently rots and every bump is reviewed. npm is left out to keep the churn low.
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
`;

export const dependabot: Integration = {
  id: 'dependabot',
  label: 'dependabot — weekly pull requests that bump the GitHub Actions pins',

  plan() {
    return [{ kind: 'writeFile', path: '.github/dependabot.yml', contents: DEPENDABOT, overwrite: true }];
  },
};
