import path from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { parse } from 'yaml';

const checkout = sourceTreeRoot();
const packageRoot = path.join(checkout, 'packages/eval') as AbsolutePath;
const ports: Ports = nodePorts(treeAssets(checkout));
const SHIM_FILES = ['judge.mjs', 'exchange.mjs'];

export const promptfooBinary = path.join(checkout, 'node_modules/.bin/promptfoo');

export interface Row {
  readonly success: boolean;
  readonly error?: string;
  readonly failureReason?: number;
  readonly testCase: { readonly metadata?: { readonly label?: string } };
}

export interface RubricJudge {
  readonly rows: () => Promise<Row[]>;
  readonly verdictOf: (name: string) => Promise<boolean | undefined>;
  readonly dispose: () => void;
}

export function stageJudgeShim(folder: AbsolutePath): string {
  for (const file of SHIM_FILES) {
    const source = ports.fs.read(path.join(packageRoot, 'assets', file) as AbsolutePath);
    if (source.kind === 'text') ports.fs.write(path.join(folder, file) as AbsolutePath, source.text);
  }
  const self = [ports.proc.self[0] ?? 'node', path.join(checkout, 'packages/cli/src/main.ts')];
  ports.fs.write(path.join(folder, 'run.json') as AbsolutePath, JSON.stringify({ self }));
  return path.join(folder, 'judge.mjs');
}

function judgeModel(skill: string): unknown {
  const text = ports.fs.read(path.join(skill, 'promptfooconfig.yaml') as AbsolutePath);
  if (text.kind !== 'text') throw new Error(`cannot read the promptfoo config of ${skill}`);
  const config = parse(text.text) as { defaultTest: { options: { provider: { config: unknown } } } };
  return config.defaultTest.options.provider.config;
}

function promptfooConfig(folder: string, shim: string): object {
  const examples = path.join(folder, 'examples');
  const names = (ports.fs.list(examples as AbsolutePath) ?? []).map((entry) => entry.name);
  return {
    providers: ['echo'],
    prompts: ['{{labeled}}'],
    defaultTest: {
      options: { provider: { id: `file://${shim}`, config: judgeModel(path.join(folder, '../../..')) } },
    },
    tests: names.map((name) => ({
      vars: { labeled: `file://${path.join(examples, name)}`, rubric: `file://${path.join(folder, 'rubric.md')}` },
      assert: [{ type: 'llm-rubric', value: '{{rubric}}' }],
      metadata: { label: name },
    })),
  };
}

async function runPromptfoo(folder: string, scratch: AbsolutePath): Promise<Row[]> {
  const configFile = path.join(scratch, 'promptfooconfig.json') as AbsolutePath;
  const outputFile = path.join(scratch, 'out.json') as AbsolutePath;
  ports.fs.write(configFile, JSON.stringify(promptfooConfig(folder, stageJudgeShim(scratch))));
  await ports.proc.run({
    command: promptfooBinary,
    args: ['eval', '--config', configFile, '--output', outputFile],
    cwd: checkout,
    environment: ports.machine.baseEnvironment({
      PROMPTFOO_CONFIG_DIR: path.join(scratch, 'db'),
      PROMPTFOO_DISABLE_TELEMETRY: '1',
      PROMPTFOO_DISABLE_UPDATE: '1',
      PROMPTFOO_CACHE_ENABLED: 'false',
    }),
    output: 'capture',
  });
  const output = ports.fs.read(outputFile);
  if (output.kind !== 'text') throw new Error('promptfoo wrote no results');
  return (JSON.parse(output.text) as { results: { results: Row[] } }).results.results;
}

export function rubricJudge(folder: string): RubricJudge {
  const scratch = ports.fs.makeTemporaryDirectory('judge-live-');
  let judged: Promise<Row[]> | undefined;
  const rows = (): Promise<Row[]> => (judged ??= runPromptfoo(folder, scratch));
  return {
    rows,
    verdictOf: async (name) => (await rows()).find((row) => row.testCase.metadata?.label === name)?.success,
    dispose: () => ports.fs.remove(scratch),
  };
}
