import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath, Io } from '@hancrafted/kernel';

import type { createAdrCommand } from '../index.ts';
import { parseJsonc } from '../sync/jsonc.pure.ts';

const OXLINT = 'node_modules/oxlint/bin/oxlint';
const HARNESS_CONFIG = 'harness.config.json';
const COMMENT_LINE = /^\s*\/\/.*$/gm;
const SCRIPT_EXPORT = /export default ([\s\S]*);/;
const NOTE_START = /^(?=note: )/m;
const BLOCK = /^\{\n[\s\S]*?^\}$/m;
const CREATED_FILE = /create (\S+) with this text/;
const CHANGED_FILE = /add these entries to (\S*\w)/;
const DELETED_KEYS = /^(?:.* )?Then delete (.*) from harness\.config\.json\.$/m;

type Json = Record<string, unknown>;

interface LintAnswer {
  readonly exit: number | null;
  readonly output: string;
}

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function merged(old: unknown, added: unknown): unknown {
  if (Array.isArray(old) && Array.isArray(added)) return [...old, ...added];
  if (!isJson(old) || !isJson(added)) return added;
  const entries = Object.entries(added).map(([key, value]) => [key, merged(old[key], value)] as const);
  return { ...old, ...Object.fromEntries(entries) };
}

function withEntries(text: string, entries: unknown): string {
  const exported = SCRIPT_EXPORT.exec(text)?.[1];
  const config = JSON.stringify(merged(parseJsonc(exported ?? text), entries), null, 2);
  return [...(text.match(COMMENT_LINE) ?? []), exported === undefined ? config : `export default ${config};`, ''].join(
    '\n',
  );
}

function withoutKeys(text: string, list: string): string {
  const config = JSON.parse(text) as Json;
  for (const path of list.split(', ')) {
    const [key, entry] = path.split('.');
    if (entry === undefined) delete config[key];
    else delete (config[key] as Json)[entry];
  }
  return JSON.stringify(config);
}

export class AdvisedProject {
  readonly #root = realpathSync(mkdtempSync(join(tmpdir(), 'lint-advice-'))) as AbsolutePath;

  readonly #repository: string;
  readonly #command: ReturnType<typeof createAdrCommand>;

  constructor(repository: string, command: ReturnType<typeof createAdrCommand>) {
    this.#repository = repository;
    this.#command = command;
  }

  write(files: Readonly<Record<string, string>>): void {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(this.#root, path)), { recursive: true });
      writeFileSync(join(this.#root, path), text);
    }
  }

  read(path: string): string {
    return readFileSync(join(this.#root, path), 'utf8');
  }

  filesAmong(paths: readonly string[]): readonly string[] {
    return paths.filter((path) => existsSync(join(this.#root, path)));
  }

  async notesOfSync(): Promise<readonly string[]> {
    let out = '';
    const print = (text: string): void => void (out += text);
    const io: Io = { out: print, err: print, readStdin: async () => '' };
    await this.#command.run(['sync'], io, { cwd: this.#root, root: this.#root, named: {} });
    return out.split(NOTE_START).filter((part) => part.startsWith('note: '));
  }

  follow(notes: readonly string[]): void {
    for (const note of notes) {
      this.#applyEntries(note, BLOCK.exec(note)?.[0] ?? '');
      const [, keys] = DELETED_KEYS.exec(note) ?? [];
      if (keys !== undefined) this.write({ [HARNESS_CONFIG]: withoutKeys(this.read(HARNESS_CONFIG), keys) });
    }
  }

  lint(): LintAnswer {
    const command = [join(this.#repository, OXLINT), '--format=unix', '.'];
    const { status, stdout, stderr } = spawnSync(process.execPath, command, { cwd: this.#root, encoding: 'utf8' });
    return { exit: status, output: stdout + stderr };
  }

  remove(): void {
    rmSync(this.#root, { recursive: true, force: true });
  }

  #applyEntries(note: string, block: string): void {
    const [, created] = CREATED_FILE.exec(note) ?? [];
    const [, changed] = CHANGED_FILE.exec(note) ?? [];
    if (created !== undefined) this.write({ [created]: block });
    if (changed !== undefined) this.write({ [changed]: withEntries(this.read(changed), JSON.parse(block)) });
  }
}
