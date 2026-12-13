import type { SetupOptions } from './github-ci-steps.types.ts';
const CHECKOUT = 'actions/checkout@v7';
const SETUP_NODE = 'actions/setup-node@v7';
export const CACHE = 'actions/cache@v6';
export const GITHUB_SCRIPT = 'actions/github-script@v8';
const HANCRAFTED_RELEASE_URL = 'https://github.com/hancrafted/cli/releases/download';
const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-x64';

export const yamlString = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const exprString = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const indent = (lines: readonly string[], spaces: number): string[] =>
  lines.map((line) => (line === '' ? line : `${' '.repeat(spaces)}${line}`));

const INSTALL_HANCRAFTED = [
  '- name: Install hancrafted',
  '  shell: node {0}',
  '  run: |',
  "    const fs = require('node:fs');",
  "    const path = require('node:path');",
  "    const { env } = require('node:process');",
  "    const { hancraftedVersion } = JSON.parse(fs.readFileSync('harness.config.json', 'utf8'));",
  `    const url = '${HANCRAFTED_RELEASE_URL}/v' + hancraftedVersion + '/${HANCRAFTED_LINUX_ASSET}';`,
  '    (async () => {',
  '      const response = await fetch(url);',
  "      if (!response.ok) throw new Error(url + ': ' + response.status);",
  "      const binary = path.join(env.RUNNER_TEMP, 'hancrafted');",
  '      fs.writeFileSync(binary, Buffer.from(await response.arrayBuffer()), { mode: 0o755 });',
  "      fs.appendFileSync(env.GITHUB_PATH, env.RUNNER_TEMP + '\\n');",
  '    })();',
];

export function setupSteps({ fullHistory, archgate }: SetupOptions): string[] {
  const lines = [
    `- uses: ${CHECKOUT}`,
    ...(fullHistory ? ['  with:', '    fetch-depth: 0'] : []),
    `- uses: ${SETUP_NODE}`,
    '  with:',
    '    node-version-file: .nvmrc',
    '    cache: npm',
    '- name: Restore node_modules',
    '  id: modules',
    `  uses: ${CACHE}`,
    '  with:',
    '    path: node_modules',
    "    key: node-modules-${{ runner.os }}-${{ hashFiles('.nvmrc', 'package-lock.json') }}",
    '- name: Install dependencies',
    "  if: steps.modules.outputs.cache-hit != 'true'",
    '  run: npm ci',
  ];
  if (!archgate) return [...lines, ...INSTALL_HANCRAFTED];
  return [
    ...lines,
    '- name: Restore the archgate binary',
    `  uses: ${CACHE}`,
    '  with:',
    '    path: ~/.archgate/bin',
    "    key: archgate-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
    ...INSTALL_HANCRAFTED,
  ];
}

export function job(id: string, body: readonly string[]): string[] {
  return [`  ${id}:`, ...indent(body, 4)];
}
