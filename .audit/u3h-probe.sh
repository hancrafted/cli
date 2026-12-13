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
{ // 5 cross-process: 6 real processes x 3 concurrent steps share one directory; one is SIGKILLed mid-run
  const { spawn } = await import('node:child_process');
  const { writeFileSync, rmSync } = await import('node:fs');
  const state = mkdtempSync(join(tmpdir(), 'slots-'));
  const out = mkdtempSync(join(tmpdir(), 'slots-out-'));
  const capacity = 6;
  const worker = join(out, 'worker.ts');
  writeFileSync(worker, `
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { nodePorts } = await import('${S}/host/src/index.ts');
const { slotPool } = await import('${S}/slots/src/pool/slot-pool.impure.ts');
const [state, out, indexText] = process.argv.slice(2);
const index = Number(indexText);
const real = nodePorts();
const pool = slotPool({ ...real, machine: { ...real.machine, stateDirectory: state } }, ${capacity});
const priority = (['push', 'commit', 'other'] as const)[index % 3];
const rank = { push: 0, commit: 1, other: 2 } as Record<string, number>;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let held = 0;
const tickets = () => { try { return readdirSync(join(state, 'slots', 'tickets')).filter((n) => n.endsWith('.json')).map((n) => { try { return JSON.parse(readFileSync(join(state, 'slots', 'tickets', n), 'utf8')); } catch { return undefined; } }).filter(Boolean); } catch { return []; } };
const step = async (lane: number) => {
  for (let round = 0; round < 6; round += 1) {
    const created = Date.now();
    const lease = await pool.acquire({ kind: 'cpu', minimum: 1 + (lane % 2), maximum: 2 + lane, priority }, { repo: '/r', worktree: '/r', label: index + ':' + lane });
    const passed = tickets().filter((t: any) => t.request.kind === 'cpu' && t.pid !== process.pid && rank[t.request.priority ?? 'other'] <= rank[priority] && t.createdAt < created - 5).length;
    held += lease.cpu; writeFileSync(join(out, 'held-' + process.pid), String(held));
    appendFileSync(join(out, 'grants'), JSON.stringify({ pid: process.pid, passed }) + '\\n');
    await pause(40 + ((index * 31 + lane * 17 + round * 13) % 160));
    held -= lease.cpu; writeFileSync(join(out, 'held-' + process.pid), String(held));
    lease.release();
  }
};
await Promise.all([0, 1, 2].map(step));
process.exit(0);
`);
  const children = Array.from({ length: 6 }, (_, i) => spawn(process.execPath, [worker, state, out, String(i)], { stdio: ['ignore', 'ignore', 'inherit'] }));
  const exits = children.map((child) => new Promise<number | null>((done) => child.on('exit', (code) => done(code))));
  const victim = children[0];
  let peakRecords = 0, peakReal = 0, sampling = true;
  const realHeld = () => readdirSync(out).filter((n) => n.startsWith('held-') && n !== `held-${victim.pid}`).reduce((t, n) => t + Number(readFileSync(join(out, n), 'utf8') || 0), 0);
  const sampler = (async () => { while (sampling) { peakRecords = Math.max(peakRecords, held(state)); peakReal = Math.max(peakReal, realHeld()); await pause(5); } })();
  const victimHolds = () => { try { return Number(readFileSync(join(out, `held-${victim.pid}`), 'utf8')) > 0; } catch { return false; } };
  void (async () => { await pause(1500); while (!victimHolds()) await pause(2); victim.kill('SIGKILL'); })();
  const deadline = new Promise<'late'>((done) => setTimeout(() => done('late'), 40_000));
  const outcome = await Promise.race([Promise.all(exits.slice(1)), deadline]);
  sampling = false; await sampler;
  for (const child of children) child.kill('SIGKILL');
  const grants = (() => { try { return readFileSync(join(out, 'grants'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } })();
  const passed = grants.filter((g: any) => g.passed > 0).length;
  const survivorsOk = outcome !== 'late' && (outcome as (number | null)[]).every((code) => code === 0);
  const leftover = held(state) + tickets(state).length;
  console.log(`5 cross-process: ${grants.length} grants over 6 processes (one SIGKILLed holding a lease), capacity ${capacity}, peak in records ${peakRecords}, peak held by live processes ${peakReal}, grants past an earlier same-or-higher ticket of another process ${passed}, survivors ${outcome === 'late' ? 'still waiting at 40 s' : 'exited ' + (outcome as (number | null)[]).join(',')}, left behind ${leftover}`);
  if (peakRecords > capacity || peakReal > capacity || passed > 0 || !survivorsOk) failures.push('5 cross-process');
  rmSync(out, { recursive: true, force: true });
}
console.log(failures.length === 0 ? 'PROBE PASS' : `PROBE FAIL: ${failures.join('; ')}`);
process.exit(failures.length === 0 ? 0 : 1);
PROBE
REPO="$PWD" timeout 300 node "$SCRIPT"
code=$?
rm -f "$SCRIPT"
exit $code
