import { basename, dirname, join } from 'node:path';
import type { AbsolutePath, IsolatedRepositoryPlace } from '@hancrafted/kernel';
import type { CopyOrigin, IsolatedCopy, IsolationPorts, SourceRepository } from './isolation.types.ts';
import { copyCommit, sourceRepository } from './repository-copy.impure.ts';

const XCODE_SELECT = '/usr/bin/xcode-select' as AbsolutePath;

const OSASCRIPT = '/usr/bin/osascript';

// decision: docs/decision-records/0004-how-a-check-is-trusted.md
const CLONE_FOLDER = `
ObjC.bindFunction('clonefile', ['int', ['char *', 'char *', 'int']]);
function run([from, to]) {
  if ($.clonefile(from, to, 0) !== 0) throw new Error('clonefile refused ' + from);
}
`;

const TEMPORARY_FOLDER = '.iso-tmp';

type FillFolder = (base: AbsolutePath) => Promise<void>;

const at = (folder: string, ...names: string[]): AbsolutePath => join(folder, ...names) as AbsolutePath;

function realOf(ports: IsolationPorts, path: string): string {
  const real = ports.fs.realPath(path as AbsolutePath);
  if (real !== undefined || dirname(path) === path) return real ?? path;
  return join(realOf(ports, dirname(path)), basename(path));
}

function homeOf(ports: IsolationPorts): AbsolutePath {
  const home = ports.machine.variables.HOME;
  if (home === undefined || home === '') throw new Error('cannot isolate: HOME is not set');
  return realOf(ports, home) as AbsolutePath;
}

function temporaryFolder(ports: IsolationPorts, root: AbsolutePath): AbsolutePath {
  const temporary = at(root, TEMPORARY_FOLDER);
  if (ports.fs.makeDirectory(temporary, true) === 'exists') {
    throw new Error(`cannot isolate: the commit already holds ${TEMPORARY_FOLDER}`);
  }
  ports.fs.makeDirectory(at(root, '.git', 'info'), false);
  ports.fs.write(at(root, '.git', 'info', 'exclude'), `${TEMPORARY_FOLDER}/\n`);
  return temporary;
}

async function searchPathOf(ports: IsolationPorts, cwd: AbsolutePath): Promise<string> {
  const inherited = ports.machine.variables.PATH ?? '/usr/bin:/bin';
  if (ports.fs.kindOf(XCODE_SELECT, true) !== 'file') return inherited;
  const environment = ports.machine.baseEnvironment();
  const args = ['--print-path'];
  const selected = await ports.proc.run({ command: XCODE_SELECT, args, cwd, environment, output: 'capture' });
  const developer = selected.stdout.trim();
  return selected.code === 0 && developer !== '' ? `${join(developer, 'usr', 'bin')}:${inherited}` : inherited;
}

async function removeFolder(ports: IsolationPorts, base: AbsolutePath): Promise<void> {
  if (ports.fs.kindOf(base, false) === undefined) return;
  const environment = ports.machine.baseEnvironment();
  const args = ['-R', 'u+rwX', base];
  await ports.proc.run({ command: '/bin/chmod', args, cwd: base, environment, output: 'capture' });
  ports.fs.remove(base);
}

export async function copyOrigin(
  ports: IsolationPorts,
  { repository, commit }: Pick<IsolatedRepositoryPlace, 'repository' | 'commit'>,
): Promise<CopyOrigin> {
  const home = homeOf(ports);
  const source = await sourceRepository(ports, repository, commit);
  return { home, source, searchPath: await searchPathOf(ports, repository) };
}

async function openFolder(ports: IsolationPorts, fill: FillFolder): Promise<IsolatedCopy> {
  const made = ports.fs.makeTemporaryDirectory('iso-');
  const base = ports.fs.realPath(made) ?? made;
  const remove = () => removeFolder(ports, base);
  try {
    await fill(base);
    const root = at(base, 'copy');
    return { base, root, temporary: temporaryFolder(ports, root), remove };
  } catch (error) {
    await remove();
    throw error;
  }
}

export const openCopyOfCommit = (ports: IsolationPorts, source: SourceRepository): Promise<IsolatedCopy> =>
  openFolder(ports, (base) => copyCommit(ports, source, base));

export const openClone = (ports: IsolationPorts, prepared: AbsolutePath): Promise<IsolatedCopy> =>
  openFolder(ports, async (base) => {
    const root = at(base, 'copy');
    const environment = ports.machine.baseEnvironment();
    const args = ['-l', 'JavaScript', '-e', CLONE_FOLDER, prepared, root];
    const cloned = await ports.proc.run({ command: OSASCRIPT, args, cwd: base, environment, output: 'capture' });
    if (cloned.code !== 0) throw new Error(`cannot isolate: cloning ${prepared} failed: ${cloned.stderr.trim()}`);
    ports.fs.remove(at(root, TEMPORARY_FOLDER));
  });
