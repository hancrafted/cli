const CHECKOUT = 'actions/checkout@v7';
const SETUP_NODE = 'actions/setup-node@v7';
export const CACHE = 'actions/cache@v6';
export const GITHUB_SCRIPT = 'actions/github-script@v8';
const HANCRAFTED_RELEASE_URL = 'https://github.com/hancrafted/cli/releases/download';
const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-x64';

export const yamlQuote = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const indent = (lines: readonly string[], spaces: number): string[] =>
  lines.map((line) => (line === '' ? line : `${' '.repeat(spaces)}${line}`));

const SEMVER_TEST = '/^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.]+)?$/.test(hancraftedVersion)';

const BINARY_OVERRIDE = 'HANCRAFTED_BINARY';

const MISSING_ASSET = `' has no release asset at ' + url + ' (HTTP ' + response.status + '). The hancrafted release pipeline (U7) publishes ${HANCRAFTED_LINUX_ASSET}; until a release exists, build it with bun build --compile --target=bun-linux-x64 and set ${BINARY_OVERRIDE} to the file.'`;

const INSTALL_HANCRAFTED = [
  '- name: Install hancrafted',
  '  shell: node {0}',
  '  run: |',
  "    const fs = require('node:fs');",
  "    const path = require('node:path');",
  "    const { env, exit } = require('node:process');",
  "    const { hancraftedVersion } = JSON.parse(fs.readFileSync('harness.config.json', 'utf8'));",
  "    const binary = path.join(env.RUNNER_TEMP, 'hancrafted');",
  `    if (!${SEMVER_TEST}) {`,
  "      console.error('::error::hancraftedVersion in harness.config.json is not a semantic version');",
  '      exit(1);',
  '    }',
  '    const finish = () => {',
  '      fs.chmodSync(binary, 0o755);',
  "      fs.appendFileSync(env.GITHUB_PATH, env.RUNNER_TEMP + '\\n');",
  '    };',
  `    if (env.${BINARY_OVERRIDE}) {`,
  `      fs.copyFileSync(env.${BINARY_OVERRIDE}, binary);`,
  '      finish();',
  '      return;',
  '    }',
  `    const url = '${HANCRAFTED_RELEASE_URL}/v' + hancraftedVersion + '/${HANCRAFTED_LINUX_ASSET}';`,
  '    (async () => {',
  '      const response = await fetch(url);',
  `      if (!response.ok) throw new Error('hancrafted v' + hancraftedVersion + ${MISSING_ASSET});`,
  '      fs.writeFileSync(binary, Buffer.from(await response.arrayBuffer()));',
  '      finish();',
  '    })().catch((error) => {',
  "      console.error('::error::' + error.message);",
  '      exit(1);',
  '    });',
];

const ARCHGATE_CACHE = [
  '- name: Restore the archgate binary',
  `  uses: ${CACHE}`,
  '  with:',
  '    path: ~/.archgate/bin',
  "    key: archgate-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
];

export function setupSteps(archgate: boolean): string[] {
  return [
    `- uses: ${CHECKOUT}`,
    '  with:',
    '    fetch-depth: 0',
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
    ...(archgate ? ARCHGATE_CACHE : []),
    ...INSTALL_HANCRAFTED,
  ];
}

export function job(id: string, body: readonly string[]): string[] {
  return [`  ${id}:`, ...indent(body, 4)];
}
