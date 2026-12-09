import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

// Disk-read inputs rerun the whole slow lane; Vitest matches these against absolute paths.
const TRIGGERS = [
  'package-lock.json',
  'package.json',
  // Every SKILL.md and the skills config: read by the frontmatter and frame checks.
  'skills/*/SKILL.md',
  'skills/**/markdown-harness.config.yaml',
  // Scripts the tests spawn or load at run time, outside Vitest's import graph.
  'skills/claude-project-context/scripts/**',
  'skills/drive/scripts/**',
  'skills/learnings/scripts/**',
  'skills/refine/scripts/**',
  // Markdown the drive settings test scans.
  'skills/drive/**/*.md',
  // Pages, fixtures, dynamically loaded checks and frozen eval inputs to-review reads from disk.
  'skills/to-review/assets/**',
  'skills/to-review/scripts/**',
  'skills/to-review/evals/**',
  'docs/agents/skill-home/learnings/**',
  'tests/skills-frontmatter/**',
  'eslint.config.mjs',
  'tools/lint/**',
  'tools/references/**',
  'docs/agents/reference-repos.md',
  // Eval tests spawn the fake CLI, bash and git against the eval sources and fixtures.
  'evals/fixtures/fake-cli/**',
  // The harness slow tests spawn its fake CLI, promptfoo, git and dependency-cruiser, and read each skill's config, cases, fixtures and graders.
  'evals/harness/**',
  'evals/skills/**',
  '.dependency-cruiser.cjs',
  'evals/core/**',
  'evals/agents/**',
  'evals/runners/**',
  'evals/refine/**',
  'vitest.slow.config.mts',
];

export default defineConfig({
  test: {
    passWithNoTests: false,
    include: ['**/*.slow.test.ts'],
    exclude: [...configDefaults.exclude, '.worktrees/**', '.references/**', '.agents/**', '.claude/**'],
    globalSetup: ['tests/slow-fence/strip-git-env.setup.ts'],
    setupFiles: ['evals/core/strip-git-env.setup.ts'],
    testTimeout: 60_000,
    forceRerunTriggers: [
      ...configDefaults.forceRerunTriggers,
      ...TRIGGERS.map((glob) => path.join(import.meta.dirname, glob)),
    ],
  },
});
