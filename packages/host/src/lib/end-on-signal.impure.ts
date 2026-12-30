import { spawnSync, type ChildProcess } from 'node:child_process';
import { rmSync } from 'node:fs';
import { constants } from 'node:os';
import { signalGroup } from './process-group.impure.ts';

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

type EndSignal = (typeof SIGNALS)[number];

const GRACE_MILLISECONDS = 5_000;

const POLL_MILLISECONDS = 50;

const SIGNAL_EXIT_CODE_BASE = 128;

const groups = new Set<number>();

const childrenWithoutGroup = new Set<ChildProcess>();

const folders = new Set<string>();

let ending = false;

export const isEnding = (): boolean => ending;

function removeFolder(folder: string): void {
  try {
    spawnSync('chmod', ['-R', 'u+rwX', folder], { stdio: 'ignore' });
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  } catch (error) {
    process.stderr.write(`cannot remove ${folder}: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}

function end(signal: EndSignal): void {
  for (const group of groups) signalGroup(group, 'SIGKILL');
  for (const child of childrenWithoutGroup) child.kill('SIGKILL');
  for (const folder of folders) removeFolder(folder);
  process.exit(SIGNAL_EXIT_CODE_BASE + constants.signals[signal]);
}

function onSignal(signal: EndSignal): void {
  if (ending) return end(signal);
  ending = process.listenerCount(signal) === 1;
  for (const group of groups) signalGroup(group, 'SIGTERM');
  if (!ending) return;
  for (const child of childrenWithoutGroup) child.kill('SIGTERM');
  const started = Date.now();
  setInterval(() => {
    const alive = childrenWithoutGroup.size > 0 || [...groups].some((group) => signalGroup(group, 0));
    if (!alive || Date.now() - started >= GRACE_MILLISECONDS) end(signal);
  }, POLL_MILLISECONDS);
}

function listenWhileNeeded(): void {
  for (const signal of SIGNALS) process.off(signal, onSignal);
  if (groups.size + folders.size === 0) return;
  for (const signal of SIGNALS) process.on(signal, onSignal);
}

export function trackGroup(pid: number): void {
  groups.add(pid);
  listenWhileNeeded();
}

export function forgetGroup(pid: number): void {
  groups.delete(pid);
  listenWhileNeeded();
}

export function trackChildWithoutGroup(child: ChildProcess): void {
  childrenWithoutGroup.add(child);
  child.once('close', () => childrenWithoutGroup.delete(child));
}

export function trackFolder(realFolder: string): void {
  folders.add(realFolder);
  listenWhileNeeded();
}

export function forgetFolder(realFolder: string): void {
  folders.delete(realFolder);
  listenWhileNeeded();
}
