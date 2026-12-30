import { join } from 'node:path';
import { nodeIo, nodePorts, sourceTreeRoot } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { createSlotMonitor, servePage } from './slot-monitor.ts';

const DEFAULT_PORT = 4517;
const SAMPLE_MILLISECONDS = 1_000;

const root = sourceTreeRoot();
const ports = nodePorts();
const page = ports.fs.read(join(root, 'tooling/monitoring/assets/slot-pool.html') as AbsolutePath);
if (page.kind !== 'text') throw new Error('tooling/monitoring/assets/slot-pool.html cannot be read');
const monitor = createSlotMonitor(ports, root);

let state = await monitor.sample();
const port = Number(ports.machine.variables.PORT ?? DEFAULT_PORT);
const { url } = await servePage({ port, page: page.text, latest: () => state });
nodeIo().out(`Slot pool monitor: ${url}\nStop it with Ctrl+C.\n`);

for (;;) {
  await ports.clock.sleep(SAMPLE_MILLISECONDS);
  state = await monitor.sample();
}
