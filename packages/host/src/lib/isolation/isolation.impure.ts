import { basename, dirname, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { isolationEnvironment } from './isolation-environment.pure.ts';
import type {
  AccessDescription,
  IsolatedPlace,
  IsolationPorts,
  IsolationRequest,
  ModelProxy,
  SourceRepository,
} from './isolation.types.ts';
import { startModelProxy } from './model-proxy.impure.ts';
import { copyCommit, sourceRepository } from './repository-copy.impure.ts';
import { sandboxProfile } from './sandbox-profile.pure.ts';

const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

const XCODE_SELECT = '/usr/bin/xcode-select' as AbsolutePath;

const TEMPORARY_FOLDER = '.iso-tmp';

interface Preparation {
  readonly base: AbsolutePath;
  readonly home: AbsolutePath;
  readonly searchPath: string;
  readonly source: SourceRepository;
  readonly proxy: ModelProxy;
}

const at = (folder: string, ...names: string[]): AbsolutePath => join(folder, ...names) as AbsolutePath;

function realOf(ports: IsolationPorts, path: string): string {
  const real = ports.fs.realPath(path as AbsolutePath);
  if (real !== undefined || dirname(path) === path) return real ?? path;
  return join(realOf(ports, dirname(path)), basename(path));
}

function located(ports: IsolationPorts, access: AccessDescription, home: AbsolutePath): AccessDescription {
  const both = (entries: readonly string[]): string[] => {
    const literal = entries.map((entry) => join(home, entry));
    return [...new Set([...literal, ...literal.map((path) => realOf(ports, path))])];
  };
  return { ...access, state: both(access.state), frozen: both(access.frozen), hidden: both(access.hidden) };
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
  ports.fs.makeDirectory(at(temporary, 'codex-sqlite'), false);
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

async function removePlace(ports: IsolationPorts, base: AbsolutePath): Promise<void> {
  if (ports.fs.kindOf(base, false) === undefined) return;
  const environment = ports.machine.baseEnvironment();
  const args = ['-R', '-P', 'u+rwX', base];
  await ports.proc.run({ command: '/bin/chmod', args, cwd: base, environment, output: 'capture' });
  ports.fs.remove(base);
}

function place(ports: IsolationPorts, request: IsolationRequest, prepared: Preparation): IsolatedPlace {
  const { base, home, searchPath, source, proxy } = prepared;
  const root = at(base, 'copy');
  const temporary = temporaryFolder(ports, root);
  const loopbackPorts = [proxy.port, ...(request.loopbackPorts ?? [])];
  const paths = { home, root, sources: source.locations, loopbackPorts };
  const profile = sandboxProfile(located(ports, request.access, home), paths);
  let closed: Promise<void> | undefined;
  return {
    root,
    environment: isolationEnvironment(temporary, proxy.port, searchPath),
    wrap: (command, args) => ({ command: SANDBOX_EXEC, args: ['-p', profile, command, ...args] }),
    refusedConnections: () => proxy.refusedConnections(),
    close() {
      closed ??= proxy.close().then(() => removePlace(ports, base));
      return closed;
    },
  };
}

export async function openIsolation(ports: IsolationPorts, request: IsolationRequest): Promise<IsolatedPlace> {
  if (ports.machine.platform !== 'darwin') {
    throw new Error(
      `cannot isolate an agent on ${ports.machine.platform}: isolation needs sandbox-exec, which only macOS has`,
    );
  }
  const home = homeOf(ports);
  const source = await sourceRepository(ports, request.repository, request.commit);
  const made = ports.fs.makeTemporaryDirectory('iso-');
  const base = ports.fs.realPath(made) ?? made;
  let proxy: ModelProxy | undefined;
  try {
    await copyCommit(ports, source, base);
    const searchPath = await searchPathOf(ports, base);
    proxy = await startModelProxy(request.access, ports.dial);
    return place(ports, request, { base, home, searchPath, source, proxy });
  } catch (error) {
    await proxy?.close();
    await removePlace(ports, base);
    throw error;
  }
}
