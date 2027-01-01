import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

import { describeDrift, fallowConfigOf, packageGlobsOf, zoneGlobsOf, type FallowConfig } from './fallow-config.ts';

const CONFIG_FILE = 'harness.config.json';
const TARGET_FILE = '.fallowrc.json';
const FORMATTER = 'node_modules/oxfmt/bin/oxfmt';

function expectedConfig(): FallowConfig {
  const harness: Record<string, unknown> = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'));
  return fallowConfigOf(zoneGlobsOf(harness.zoneGlobs), packageGlobsOf(harness.packageGlob));
}

function formatted(config: FallowConfig): string {
  const input = `${JSON.stringify(config, null, 2)}\n`;
  const result = spawnSync(process.execPath, [FORMATTER, '--stdin-filepath', TARGET_FILE], { input, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`oxfmt failed on the generated ${TARGET_FILE}: ${result.stderr}`);
  return result.stdout;
}

function currentFile(): string | undefined {
  try {
    return readFileSync(TARGET_FILE, 'utf8');
  } catch {
    return undefined;
  }
}

function parsed(text: string | undefined): unknown {
  try {
    return text === undefined ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

function check(config: FallowConfig): number {
  const current = currentFile();
  if (current === formatted(config)) return 0;
  const lines = current === undefined ? [`${TARGET_FILE} does not exist`] : describeDrift(parsed(current), config);
  for (const line of lines.length > 0 ? lines : [`${TARGET_FILE} differs from the generated text`]) console.error(line);
  console.error(`${TARGET_FILE} is out of date with zoneGlobs: run npm run gen:fallowrc`);
  return 1;
}

function generate(config: FallowConfig): number {
  writeFileSync(TARGET_FILE, formatted(config));
  console.log(`${TARGET_FILE}: ${config.boundaries.zones.length} zones`);
  return 0;
}

function main(): number {
  try {
    const config = expectedConfig();
    return process.argv.includes('--check') ? check(config) : generate(config);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

process.exitCode = main();
