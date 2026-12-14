import type { CheckoutFacts, Violation } from './preflight.types.ts';
export const HEALTHY_CHECKOUT: CheckoutFacts = {
  inRepository: true,
  nodeModules: 'directory',
  hooksNotInstalled: false,
  missingHooks: [],
  coreBare: false,
  coreSymlinksDisabled: false,
  claudeRulesNotLinks: [],
};

type Check = (facts: CheckoutFacts) => Violation | null;

const CHECKS: Check[] = [
  (facts) =>
    facts.nodeModules === 'symlink'
      ? {
          id: 'node-modules-symlink',
          problem: 'node_modules is a symlink; bundlers, mh check and the build refuse it.',
          fix: 'Remove the symlink and run `npm ci` in this checkout.',
        }
      : null,
  (facts) =>
    facts.nodeModules === 'missing'
      ? {
          id: 'node-modules-missing',
          problem: 'node_modules is missing; no check can run.',
          fix: 'Run `npm ci` in this checkout.',
        }
      : null,
  (facts) =>
    facts.nodeModules === 'stale'
      ? {
          id: 'node-modules-stale',
          problem:
            'node_modules does not match package-lock.json (node_modules/.package-lock.json is missing or lists other packages), so checks would run against the wrong dependencies.',
          fix: 'Run `npm ci` in this checkout.',
        }
      : null,
  (facts) =>
    facts.hooksNotInstalled
      ? {
          id: 'hooks-not-installed',
          problem:
            "git does not run this repository's hooks (core.hooksPath is unset or points at a folder that does not exist), so commits and pushes run unguarded.",
          fix: 'Run `npm run prepare` in this checkout (`npm ci` runs it); it sets core.hooksPath.',
        }
      : null,
  (facts) =>
    facts.missingHooks.length > 0
      ? {
          id: 'hook-missing',
          problem: `git hooks the repository requires are missing: ${facts.missingHooks.join(', ')}.`,
          fix: 'Restore each missing hook file from git, or write it so it calls the matching `hancrafted verify` plan.',
        }
      : null,
  (facts) =>
    facts.coreBare
      ? {
          id: 'core-bare',
          problem:
            'core.bare=true is set on a checkout that has a working tree; git status, commit and worktrees misbehave.',
          fix: 'Run `git config core.bare false` in the main checkout.',
        }
      : null,
  (facts) =>
    facts.coreSymlinksDisabled
      ? {
          id: 'core-symlinks-disabled',
          problem: 'core.symlinks=false is set, so git cannot create the symlinks the harness relies on.',
          fix: 'Enable symlinks (on Windows: Developer Mode), run `git config core.symlinks true`, then check out the links again.',
        }
      : null,
  (facts) =>
    facts.claudeRulesNotLinks.length > 0
      ? {
          id: 'claude-rules-not-links',
          problem: `.claude/rules entries are not real links: ${facts.claudeRulesNotLinks.join(', ')}.`,
          fix: 'Enable symlinks, then run `git rm --cached` and `git checkout` on those entries, or re-run the harness update.',
        }
      : null,
];

const NOT_A_REPOSITORY: Violation = {
  id: 'not-a-repository',
  problem: 'this folder is not inside a git repository, so there is no project here to verify.',
  fix: 'Run verify from the root of a project checkout, or run `git init` in a new project first.',
};

export function findViolations(facts: CheckoutFacts): Violation[] {
  if (!facts.inRepository) return [NOT_A_REPOSITORY];
  return CHECKS.map((check) => check(facts)).filter((violation): violation is Violation => violation !== null);
}

export function violationLines(violations: readonly Violation[]): string[] {
  return violations.map((violation) => `✖ preflight [${violation.id}] ${violation.problem}\n  fix: ${violation.fix}`);
}
