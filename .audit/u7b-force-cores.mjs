import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
const count = Number(process.env.FORCE_CORES);
if (Number.isInteger(count) && count > 0) {
  const real = os.cpus;
  os.cpus = () => real().slice(0, count);
  os.availableParallelism = () => count;
  syncBuiltinESMExports();
}
