import { posix } from 'node:path';

import type { CiBinary } from '../plan/plan.types.ts';
import { actionUses } from './action-pins.pure.ts';

const BUN_VERSION = '1.3.14';
const BINARY_ARTIFACT = 'hancrafted-binary';
export const BINARY_JOB = 'binary';
const HANCRAFTED_RELEASE_URL = 'https://github.com/hancrafted/cli/releases/download';
const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-x64';

export const yamlQuote = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const indent = (lines: readonly string[], spaces: number): string[] =>
  lines.map((line) => (line === '' ? line : `${' '.repeat(spaces)}${line}`));

const SEMVER_TEST = '/^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.]+)?$/.test(hancraftedVersion)';

const PINNED_VERSION = `/^\\uFEFF?hancraftedVersion:[ \\t]+(?:'([^'\\r\\n]*)'|"([^"\\r\\n]*)"|([^\\s'"#][^\\r\\n]*?))[ \\t]*(?:[ \\t]#.*)?\\r?$/m`;

const NO_PIN = `"::error::CI finds no hancraftedVersion in hancrafted.config.yaml. Write it at the start of a line of its own, such as hancraftedVersion: '1.2.3'."`;

const BINARY_OVERRIDE = 'HANCRAFTED_BINARY';

const MISSING_BINARY = `'hancrafted v' + hancraftedVersion + ' has no release asset at ' + url + ' (HTTP ' + status + '). hancraftedVersion in hancrafted.config.yaml must name a published hancrafted release, or set init.ciBinary to build the binary from source.'`;

const UNAVAILABLE = `'GitHub answered HTTP ' + response.status + ' for ' + address + '. That is an outage or a rate limit, not a missing release.'`;

const UNREACHABLE = `'The download of ' + address + ' failed: ' + error.message + ' (' + cause + '). That is a network error, not a missing release.'`;

const MISSING_SUM = `'hancrafted v' + hancraftedVersion + ' publishes no sha256 sum for ${HANCRAFTED_LINUX_ASSET} at ' + url + '.sha256 (HTTP ' + status + '). Do not bypass the check. Set hancraftedVersion in hancrafted.config.yaml to a release that publishes the sum.'`;

const INSTALL_HANCRAFTED = [
  '- name: Install hancrafted',
  '  shell: node {0}',
  '  run: |',
  "    const fs = require('node:fs');",
  "    const path = require('node:path');",
  "    const { createHash } = require('node:crypto');",
  "    const { env, exit } = require('node:process');",
  "    const config = fs.readFileSync('hancrafted.config.yaml', 'utf8');",
  `    const pin = ${PINNED_VERSION}.exec(config);`,
  '    if (pin === null) {',
  `      console.error(${NO_PIN});`,
  '      exit(1);',
  '    }',
  "    const hancraftedVersion = pin[1] ?? pin[2] ?? pin[3] ?? '';",
  "    const binary = path.join(env.RUNNER_TEMP, 'hancrafted');",
  `    if (!${SEMVER_TEST}) {`,
  "      console.error('::error::hancraftedVersion in hancrafted.config.yaml is not a semantic version');",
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
  '    const waits = [2000, 5000, 15000];',
  '    const attempt = async (address) => {',
  '      try {',
  '        const response = await fetch(address, { signal: AbortSignal.timeout(90000) });',
  `        if (response.status === 429 || response.status >= 500) return { problem: ${UNAVAILABLE} };`,
  '        if (!response.ok) return { missing: response.status };',
  '        return { bytes: Buffer.from(await response.arrayBuffer()) };',
  '      } catch (error) {',
  "        const reason = [error.cause?.code, error.cause?.message].filter(Boolean).join(': ') || error.name;",
  "        const cause = reason.replace(/\\s+/g, ' ').trim();",
  `        return { problem: ${UNREACHABLE} };`,
  '      }',
  '    };',
  '    const fetchAsset = async (address, explain) => {',
  '      let answer = await attempt(address);',
  '      for (const wait of waits) {',
  '        if (answer.problem === undefined) break;',
  "        console.log('::warning::' + answer.problem + ' Trying again in ' + wait / 1000 + ' s.');",
  '        await new Promise((done) => setTimeout(done, wait));',
  '        answer = await attempt(address);',
  '      }',
  "      if (answer.problem !== undefined) throw new Error(answer.problem + ' Gave up after ' + (waits.length + 1) + ' attempts: re-run the job.');",
  '      if (answer.missing !== undefined) throw new Error(explain(answer.missing));',
  '      return answer.bytes;',
  '    };',
  '    (async () => {',
  `      const bytes = await fetchAsset(url, (status) => ${MISSING_BINARY});`,
  `      const published = (await fetchAsset(url + '.sha256', (status) => ${MISSING_SUM})).toString('utf8').trim().split(/\\s+/)[0].toLowerCase();`,
  `      if (!/^[0-9a-f]{64}$/.test(published)) throw new Error('${HANCRAFTED_LINUX_ASSET}.sha256 at ' + url + '.sha256 does not start with a SHA-256 sum');`,
  "      const actual = createHash('sha256').update(bytes).digest('hex');",
  `      if (actual !== published) throw new Error('${HANCRAFTED_LINUX_ASSET} from ' + url + ' does not match its published SHA-256 sum (expected ' + published + ', got ' + actual + '). The download is corrupted or replaced. Do not bypass this check: re-run the job, then check the release and run gh attestation verify.');`,
  '      fs.writeFileSync(binary, bytes);',
  '      finish();',
  '    })().catch((error) => {',
  "      console.error('::error::' + error.message);",
  '      exit(1);',
  '    });',
];

const ARCHGATE_CACHE = [
  '- name: Restore the archgate binary',
  `  uses: ${actionUses('cache')}`,
  '  with:',
  '    path: ~/.archgate/bin',
  "    key: archgate-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
];

const binaryDirectory = '${{ runner.temp }}/hancrafted-binary';

const installBuilt = (binary: CiBinary): string[] => [
  '- name: Download the hancrafted binary built from this commit',
  `  uses: ${actionUses('downloadArtifact')}`,
  '  with:',
  `    name: ${BINARY_ARTIFACT}`,
  `    path: ${binaryDirectory}`,
  '- name: Install hancrafted',
  '  shell: node {0}',
  '  env:',
  `    ${BINARY_OVERRIDE}: ${yamlQuote(`${binaryDirectory}/${posix.basename(binary.path.replaceAll('\\', '/'))}`)}`,
  '  run: |',
  "    const fs = require('node:fs');",
  "    const path = require('node:path');",
  "    const { env } = require('node:process');",
  "    const binary = path.join(env.RUNNER_TEMP, 'hancrafted');",
  `    fs.copyFileSync(env.${BINARY_OVERRIDE}, binary);`,
  '    fs.chmodSync(binary, 0o755);',
  "    fs.appendFileSync(env.GITHUB_PATH, env.RUNNER_TEMP + '\\n');",
];

export const needsBinary = (binary: CiBinary | undefined, others: readonly string[] = []): string[] => {
  const ids = [...(binary === undefined ? [] : [BINARY_JOB]), ...others];
  if (ids.length === 0) return [];
  return [ids.length === 1 ? `needs: ${ids[0]}` : `needs: [${ids.join(', ')}]`];
};

const CHECKOUT = [`- uses: ${actionUses('checkout')}`, '  with:', '    fetch-depth: 0'];

const nodeSteps = (): string[] => [
  ...CHECKOUT,
  `- uses: ${actionUses('setupNode')}`,
  '  with:',
  '    node-version-file: .nvmrc',
  '    cache: npm',
  '- name: Restore node_modules',
  '  id: modules',
  `  uses: ${actionUses('cache')}`,
  '  with:',
  '    path: node_modules',
  "    key: node-modules-${{ runner.os }}-${{ hashFiles('.nvmrc', 'package-lock.json') }}",
  '- name: Install dependencies',
  "  if: steps.modules.outputs.cache-hit != 'true'",
  '  run: npm ci',
];

export const SETUP_BUN = [
  '- name: Set up bun',
  `  uses: ${actionUses('setupBun')}`,
  '  with:',
  `    bun-version: ${BUN_VERSION}`,
];

const installSteps = (binary?: CiBinary): string[] =>
  binary === undefined ? INSTALL_HANCRAFTED : installBuilt(binary);

export const checkoutWithBinary = (binary?: CiBinary): string[] => [...CHECKOUT, ...installSteps(binary)];

export function setupSteps(archgate: boolean, binary?: CiBinary): string[] {
  return [...nodeSteps(), ...(archgate ? ARCHGATE_CACHE : []), ...installSteps(binary)];
}

export function binaryJob(binary: CiBinary): string[] {
  return job(BINARY_JOB, [
    'name: build hancrafted',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 15',
    'steps:',
    ...indent(
      [
        ...nodeSteps(),
        ...SETUP_BUN,
        '- name: Build the hancrafted binary from this commit',
        `  run: ${yamlQuote(binary.command)}`,
        '- name: Upload the binary',
        `  uses: ${actionUses('uploadArtifact')}`,
        '  with:',
        `    name: ${BINARY_ARTIFACT}`,
        `    path: ${yamlQuote(binary.path)}`,
        '    if-no-files-found: error',
        '    overwrite: true',
        '    retention-days: 1',
      ],
      2,
    ),
  ]);
}

export function job(id: string, body: readonly string[]): string[] {
  return [`  ${id}:`, ...indent(body, 4)];
}
