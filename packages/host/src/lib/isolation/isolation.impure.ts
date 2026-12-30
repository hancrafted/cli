import { copyOrigin, openClone, openCopyOfCommit } from './isolated-copy.impure.ts';
import { isolationEnvironment } from './isolation-environment.pure.ts';
import type {
  CopyOrigin,
  IsolatedCopy,
  IsolatedPlace,
  IsolationPorts,
  IsolationRequest,
  ModelProxy,
} from './isolation.types.ts';
import { startModelProxy } from './model-proxy.impure.ts';
import { sandboxProfile, sandboxed } from './sandbox-profile.pure.ts';

interface Opened {
  readonly origin: CopyOrigin;
  readonly copy: IsolatedCopy;
  readonly proxy: ModelProxy;
}

function place(request: IsolationRequest, { origin, copy, proxy }: Opened): IsolatedPlace {
  const { root, temporary } = copy;
  const loopbackPorts = [proxy.port, ...(request.loopbackPorts ?? [])];
  const systemServices = request.access.systemServices ?? [];
  const paths = { home: origin.home, root, sources: origin.source.locations, loopbackPorts, systemServices };
  const profile = sandboxProfile(paths);
  let closed: Promise<void> | undefined;
  return {
    root,
    temporary,
    environment: isolationEnvironment(temporary, proxy.port, origin.searchPath),
    wrap: (command, args) => sandboxed(profile, command, args),
    refusedConnections: () => proxy.refusedConnections(),
    close() {
      closed ??= proxy.close().then(() => copy.remove());
      return closed;
    },
  };
}

export function refuseOtherPlatform({ machine }: Pick<IsolationPorts, 'machine'>, task = 'isolate an agent'): void {
  if (machine.platform === 'darwin') return;
  throw new Error(`cannot ${task} on ${machine.platform}: isolation needs sandbox-exec, which only macOS has`);
}

export async function openIsolation(ports: IsolationPorts, request: IsolationRequest): Promise<IsolatedPlace> {
  refuseOtherPlatform(ports);
  const origin = await copyOrigin(ports, request);
  const { preparedCopy } = request;
  const copy = await (preparedCopy === undefined
    ? openCopyOfCommit(ports, origin.source)
    : openClone(ports, preparedCopy));
  let proxy: ModelProxy | undefined;
  try {
    proxy = await startModelProxy(request.access, ports.dial);
    return place(request, { origin, copy, proxy });
  } catch (error) {
    await proxy?.close();
    await copy.remove();
    throw error;
  }
}
