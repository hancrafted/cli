import { isRecord } from '../../core/guards.pure.ts';
import { parseConfig, runProvider } from './provider-run.ts';

const [target = '', optionsJson = '{}'] = process.argv.slice(2);

try {
  const options: unknown = JSON.parse(optionsJson);
  console.log(await runProvider(target, parseConfig(isRecord(options) ? options.config : undefined)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
