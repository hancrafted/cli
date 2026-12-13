#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
SCRIPT=$(mktemp -t u3h-probe).ts
cat > "$SCRIPT" <<'PROBE'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const S = `${process.env.REPO}/packages`;
const failures: string[] = [];
const { nodeFs } = await import(`${S}/host/src/lib/node-fs.impure.ts`);
const { slotPool } = await import(`${S}/slots/src/pool/slot-pool.impure.ts`);
const owner = { repo: '/r', worktree: '/r', label: 'x' };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ports(state: string, o: { offset?: number; beat?: number; idle?: number; cores?: number } = {}) {
  let tick = 0;
  const idle = o.idle ?? 1;
  return {
    fs: nodeFs,
    proc: { pid: process.pid, isAlive: (p: number) => p === process.pid },
    clock: {
      now: () => Date.now() + (o.offset ?? 0),
      sleep: (ms: number) => new Promise((r) => setTimeout(r, ms)),
      repeat: (ms: number, task: () => void) => { const i = setInterval(task, o.beat ?? ms); return () => clearInterval(i); },
    },
    machine: { stateDirectory: state, cores: o.cores ?? 8, cpuTimes: () => { tick += 1000; return [{ idle: tick * idle, busy: tick * (1 - idle) }]; } },
  };
}
const read = (dir: string) => { try { return readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => { try { return JSON.parse(readFileSync(join(dir, n), 'utf8')); } catch { return undefined; } }).filter(Boolean); } catch { return []; } };
const held = (state: string) => read(join(state, 'slots', 'leases')).reduce((t: number, l: any) => t + (l.holding.kind === 'cpu' ? l.holding.cpu : 0), 0);
const tickets = (state: string) => read(join(state, 'slots', 'tickets'));

{ // 1 resurrection
  const state = mkdtempSync(join(tmpdir(), 'slots-'));
  const la = await slotPool(ports(state, { beat: 300 }), 4).acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
  const lb = await slotPool(ports(state, { offset: 61_000 }), 4).acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
  await pause(700);
  const sum1 = held(state);
  console.log('1 resurrection: A cpu', la.cpu, 'B cpu', lb.cpu, 'held sum', sum1, 'capacity 4; A re-queued:', tickets(state).map((t: any) => t.id).includes(la.id));
  if (sum1 > 4) failures.push('1 capacity exceeded');
  lb.release(); await pause(700);
  console.log('1 after B release: held sum', held(state), 'A lease back:', read(join(state, 'slots', 'leases')).map((l: any) => l.id).includes(la.id));
  la.release();
}
{ // 2 undecodable
  const state = mkdtempSync(join(tmpdir(), 'slots-'));
  const t0 = Date.now();
  const ac = new AbortController(); setTimeout(() => ac.abort(), 2500);
  try { await slotPool(ports(state), 4).acquire({ kind: 'exclusive', resource: 'port:1.5' } as any, owner, ac.signal); console.log('2 port:1.5 granted: a lease no other process can read'); failures.push('2 unrecordable request granted'); }
  catch (e) { console.log('2 port:1.5 rejected after', Date.now() - t0, 'ms:', (e as Error).message); if (Date.now() - t0 > 1000) failures.push('2 undecodable request waited'); }
}
async function headCase(label: string, holder: any, holdCpu: number, head: any, behind: any, state: string) {
  const h = await holder.acquire({ kind: 'cpu', minimum: holdCpu, maximum: holdCpu }, owner);
  const ac = new AbortController();
  const heading = head.acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner, ac.signal); heading.catch(() => undefined);
  while (tickets(state).length < 1) await pause(5);
  const b = await behind.acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
  const waiting = tickets(state).length;
  setTimeout(() => ac.abort(), 1000);
  const hl = await heading.catch(() => undefined);
  console.log(label, 'tickets still waiting when the one behind was granted:', waiting, '| head granted cpu', hl?.cpu ?? 'never', '| behind cpu', b.cpu);
  if (waiting > 0 || hl === undefined) failures.push(`${label} head passed`);
  [h, b, hl].forEach((l: any) => l?.release());
}
{ const state = mkdtempSync(join(tmpdir(), 'slots-'));
  await headCase('3 capacity mismatch (head cap 4, behind cap 15):', slotPool(ports(state, { cores: 16 }), 15), 6, slotPool(ports(state, { cores: 16 }), 4), slotPool(ports(state, { cores: 16 }), 15), state); }
{ const state = mkdtempSync(join(tmpdir(), 'slots-'));
  await headCase('3b idle mismatch (head idle .05, behind .5):', slotPool(ports(state, { cores: 16 }), 15), 8, slotPool(ports(state, { cores: 16, idle: 0.05 }), 15), slotPool(ports(state, { cores: 16, idle: 0.5 }), 15), state); }
{ // 4 stress: 10 pools, varied idle readings, mixed classes; sample capacity and head passing
  const state = mkdtempSync(join(tmpdir(), 'slots-'));
  const capacity = 6;
  const pools = Array.from({ length: 10 }, (_, i) => slotPool(ports(state, { cores: 8, idle: [0.05, 0.3, 0.6, 1][i % 4] }), capacity));
  let peak = 0, passed = 0, sampling = true, grants = 0;
  const sampler = (async () => { while (sampling) { peak = Math.max(peak, held(state)); await pause(2); } })();
  const rank: any = { push: 0, commit: 1, other: 2 };
  const one = async (i: number) => {
    const priority = (['push', 'commit', 'other', 'other'] as const)[i % 4];
    await pause(Math.floor((i * 37) % 300));
    const created = Date.now();
    const lease = await pools[i % 10].acquire({ kind: 'cpu', minimum: 1 + (i % 2), maximum: 1 + (i % 4), priority }, owner);
    grants += 1;
    const ahead = tickets(state).filter((t: any) => t.request.kind === 'cpu' && (rank[t.request.priority ?? 'other'] < rank[priority] || (rank[t.request.priority ?? 'other'] === rank[priority] && t.createdAt < created - 1)));
    passed += ahead.length > 0 ? 1 : 0;
    await pause(20 + ((i * 13) % 60));
    lease.release();
  };
  await Promise.all(Array.from({ length: 60 }, (_, i) => one(i)));
  sampling = false; await sampler;
  if (peak > capacity || passed > 0) failures.push('4 stress');
  console.log(`4 stress: ${grants} grants over 10 processes, capacity ${capacity}, peak held ${peak}, grants made while an earlier same-or-higher cpu ticket waited: ${passed}`);
}
console.log(failures.length === 0 ? 'PROBE PASS' : `PROBE FAIL: ${failures.join('; ')}`);
process.exit(failures.length === 0 ? 0 : 1);
PROBE
REPO="$PWD" timeout 300 node "$SCRIPT"
code=$?
rm -f "$SCRIPT"
exit $code
