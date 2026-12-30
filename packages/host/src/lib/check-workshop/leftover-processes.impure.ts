import { spawnSync } from 'node:child_process';
import type { IsolatedCopy } from '../isolation/isolation.types.ts';
import type { CheckWorkshopPorts } from './check-workshop.types.ts';

const OSASCRIPT = '/usr/bin/osascript';

const LONGEST_SEARCH_MILLISECONDS = 10_000;

const QUIET_MILLISECONDS = 100;

// decision: docs/decision-records/0004-how-a-check-is-trusted.md
const END_PROCESSES_THAT_MAY_WRITE_ONLY_THE_COPY = `
const MOST_PROCESSES = 100000;
const PATH_WITHOUT_REPORT = 0x40000001;
const SETTLED_MILLISECONDS = 50;
ObjC.bindFunction('calloc', ['int *', ['long', 'long']]);
ObjC.bindFunction('proc_listallpids', ['int', ['int *', 'int']]);
ObjC.bindFunction('sandbox_check', ['int', ['int', 'char *', 'int', 'char *', 'long', 'long', 'long', 'long', 'char *']]);
ObjC.bindFunction('kill', ['int', ['int', 'int']]);
function run([copy, around, longest, quiet]) {
  const now = () => $.NSProcessInfo.processInfo.systemUptime * 1000;
  const deadline = now() + Number(longest);
  const cleared = new Set();
  const firstSeen = new Map();
  const isSettled = (pid) => now() - firstSeen.get(pid) > SETTLED_MILLISECONDS;
  const list = $.calloc(MOST_PROCESSES, 4);
  const mayNotWrite = (pid, path) =>
    $.sandbox_check(pid, 'file-write-data', PATH_WITHOUT_REPORT, path, 0, 0, 0, 0, path) !== 0;
  const endAll = () => {
    const count = $.proc_listallpids(list, MOST_PROCESSES * 4);
    if (count < 1) throw new Error('no process is listed');
    const pids = Array.from({ length: count }, (_, index) => list[index]).filter((pid) => pid > 1 && !cleared.has(pid));
    const left = pids.filter((pid) => mayNotWrite(pid, around) && !mayNotWrite(pid, copy));
    left.forEach((pid) => $.kill(pid, 9));
    for (const pid of pids.filter((pid) => !left.includes(pid))) {
      if (!firstSeen.has(pid)) firstSeen.set(pid, now());
      else if (isSettled(pid)) cleared.add(pid);
    }
    return left.length;
  };
  endAll();
  let quietSince = now();
  while (now() - quietSince < Number(quiet)) {
    if (endAll() > 0) quietSince = now();
    if (quietSince > deadline) throw new Error('processes are left');
  }
  return 'none left';
}
`;

const searchArguments = ({ base, root }: IsolatedCopy): string[] => [
  '-l',
  'JavaScript',
  '-e',
  END_PROCESSES_THAT_MAY_WRITE_ONLY_THE_COPY,
  root,
  base,
  String(LONGEST_SEARCH_MILLISECONDS),
  String(QUIET_MILLISECONDS),
];

export function endLeftoversNow(copy: IsolatedCopy): void {
  spawnSync(OSASCRIPT, searchArguments(copy), { stdio: 'ignore', timeout: 2 * LONGEST_SEARCH_MILLISECONDS });
}

export async function endLeftovers(ports: CheckWorkshopPorts, copy: IsolatedCopy): Promise<boolean> {
  const { code, stdout } = await ports.proc.run({
    command: OSASCRIPT,
    args: searchArguments(copy),
    cwd: copy.base,
    environment: ports.machine.baseEnvironment(),
    output: 'capture',
    timeoutMilliseconds: 2 * LONGEST_SEARCH_MILLISECONDS,
  });
  return code === 0 && stdout.trim() === 'none left';
}
