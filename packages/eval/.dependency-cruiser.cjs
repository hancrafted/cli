// @ts-check

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-cross-skill-scripts',
      severity: 'error',
      comment: 'A skill ships independently; its scripts import only their own skill.',
      from: { path: '^skills/([^/]+)/scripts/' },
      to: { path: '^skills/[^/]+/scripts/', pathNot: '^skills/$1/scripts/' },
    },
    {
      name: 'module-folder-through-index',
      severity: 'error',
      comment:
        "A folder under drive's scripts/ is a module: code outside it imports only its index.ts. The rule governs drive; #75 widens it.",
      from: { path: '^skills/drive/scripts/(?:[^/]+$|([^/]+)/)' },
      to: {
        path: '^skills/drive/scripts/[^/]+/',
        pathNot: ['^skills/drive/scripts/[^/]+/index\\.ts$', '^skills/drive/scripts/$1/'],
      },
    },
    {
      name: 'pure-no-node-io',
      severity: 'error',
      comment: 'Pure modules accept data and return values; I/O belongs in process adapters.',
      from: { path: '\\.pure\\.ts$' },
      to: {
        path: '^(node:)?(fs|child_process|net|http|https|http2|dns|dgram|tls|worker_threads|cluster|readline|process|os|perf_hooks|crypto)(/|$)',
      },
    },
    {
      name: 'evals-harness-imports-no-skill',
      severity: 'error',
      comment: 'evals-harness-imports-no-skill: skill folders import the harness, never the reverse.',
      from: { path: '^evals/harness/' },
      to: { path: '^evals/skills/' },
    },
    {
      name: 'evals-harness-core-imports-no-adapter',
      severity: 'error',
      comment:
        'evals-harness-core-imports-no-adapter: everything under evals/harness/ except adapters/, promptfoo/ and phoenix/ is core and depends on ports; Claude, Copilot, promptfoo and Phoenix live in those three folders.',
      from: { path: '^evals/harness/', pathNot: '^evals/harness/(adapters|promptfoo|phoenix)/' },
      to: {
        path: [
          '^evals/harness/(adapters|promptfoo|phoenix)/',
          '(^|/)node_modules/(promptfoo|@arizeai|@anthropic-ai|@github/copilot[^/]*)(/|$)',
        ],
      },
    },
    {
      name: 'evals-no-cross-skill',
      severity: 'error',
      comment: 'evals-no-cross-skill: one skill folder under evals/skills/ never imports another.',
      from: { path: '^evals/skills/([^/]+)/' },
      to: { path: '^evals/skills/[^/]+/', pathNot: '^evals/skills/$1/' },
    },
    {
      name: 'no-unresolved',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(\\.worktrees|\\.references|\\.agents|\\.claude)/' },
  },
};
