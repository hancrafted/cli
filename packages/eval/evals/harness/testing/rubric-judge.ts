import path from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { parse } from 'yaml';
import { readRun } from '../promptfoo/results-reader.ts';
import type { RunRow } from '../run-rows.types.ts';
import { variantNamed, withChoice } from '../variants.pure.ts';

const checkout = sourceTreeRoot();
const packageRoot = path.join(checkout, 'packages/eval') as AbsolutePath;
const ports: Ports = nodePorts(treeAssets(checkout));
const SHIM_FILES = ['judge.mjs', 'exchange.mjs'];
const SAMPLE = '.json';
const JUDGE_VARIANT = 'EVALS_JUDGE_VARIANT';
const TRANSFORM = `file://${path.join(packageRoot, 'evals/harness/graders/lib/reply-and-files.pure.ts')}:replyAndFiles`;
const SAMPLE_PROVIDER = `import { readFileSync } from 'node:fs';
export default class SampleProvider {
  id() {
    return 'labelled-sample';
  }
  callApi(file) {
    const { output, metadata } = JSON.parse(readFileSync(file, 'utf8'));
    return { output, metadata };
  }
}
`;

export const promptfooBinary = path.join(checkout, 'node_modules/.bin/promptfoo');

export interface RubricJudge {
  readonly rows: () => Promise<RunRow[]>;
  readonly verdictOf: (name: string) => Promise<boolean | undefined>;
  readonly judgementOf: (name: string) => Promise<'pass' | 'fail' | 'not judged'>;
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

interface JudgedSuite {
  readonly variants?: unknown;
  readonly defaultTest: { readonly options: { readonly provider: { readonly config: unknown } } };
}

function judgeConfig(skill: string, variant: string | undefined): unknown {
  const text = ports.fs.read(path.join(skill, 'promptfooconfig.yaml') as AbsolutePath);
  if (text.kind !== 'text') throw new Error(`cannot read the promptfoo config of ${skill}`);
  const suite = parse(text.text) as JudgedSuite;
  const { config } = suite.defaultTest.options.provider;
  if (variant === undefined || variant === '') return config;
  const { judge } = variantNamed(suite.variants, variant);
  if (judge === undefined) throw new Error(`variant ${variant} names no judge`);
  return withChoice(config, judge);
}

interface Fed {
  readonly provider: string;
  readonly prompt: string;
  readonly vars: (example: string) => object;
  readonly transform: object;
}

interface Judged {
  readonly folder: string;
  readonly scratch: AbsolutePath;
  readonly machine: Ports['machine'];
}

function textExamples(): Fed {
  return {
    provider: 'echo',
    prompt: '{{labeled}}',
    vars: (example) => ({ labeled: `file://${example}` }),
    transform: {},
  };
}

function runSamples(scratch: AbsolutePath): Fed {
  const provider = path.join(scratch, 'sample-provider.mjs') as AbsolutePath;
  ports.fs.write(provider, SAMPLE_PROVIDER);
  return {
    provider: `file://${provider}`,
    prompt: '{{sample}}',
    vars: (example) => ({ sample: example }),
    transform: { transform: TRANSFORM },
  };
}

function promptfooConfig({ folder, scratch, machine }: Judged): object {
  const examples = path.join(folder, 'examples');
  const names = (ports.fs.list(examples as AbsolutePath) ?? []).map((entry) => entry.name);
  const fed = names.every((name) => name.endsWith(SAMPLE)) ? runSamples(scratch) : textExamples();
  const shim = stageJudgeShim(scratch);
  return {
    providers: [fed.provider],
    prompts: [fed.prompt],
    defaultTest: {
      options: {
        provider: {
          id: `file://${shim}`,
          config: judgeConfig(path.join(folder, '../../..'), machine.variables[JUDGE_VARIANT]),
        },
      },
    },
    tests: names.map((name) => ({
      vars: { ...fed.vars(path.join(examples, name)), rubric: `file://${path.join(folder, 'rubric.md')}` },
      assert: [{ type: 'llm-rubric', value: '{{rubric}}', ...fed.transform }],
      metadata: { id: name },
    })),
  };
}

async function runPromptfoo(judged: Judged): Promise<RunRow[]> {
  const { scratch, machine } = judged;
  const configFile = path.join(scratch, 'promptfooconfig.json') as AbsolutePath;
  const outputFile = path.join(scratch, 'out.json') as AbsolutePath;
  ports.fs.write(configFile, JSON.stringify(promptfooConfig(judged)));
  await ports.proc.run({
    command: promptfooBinary,
    args: ['eval', '--config', configFile, '--output', outputFile],
    cwd: checkout,
    environment: machine.baseEnvironment({
      PROMPTFOO_CONFIG_DIR: path.join(scratch, 'db'),
      PROMPTFOO_DISABLE_TELEMETRY: '1',
      PROMPTFOO_DISABLE_UPDATE: '1',
      PROMPTFOO_CACHE_ENABLED: 'false',
    }),
    output: 'capture',
  });
  return readRun(ports.fs, outputFile).rows;
}

export function rubricJudge(folder: string, machine: Ports['machine'] = ports.machine): RubricJudge {
  const scratch = ports.fs.makeTemporaryDirectory('judge-live-');
  let judged: Promise<RunRow[]> | undefined;
  const rows = (): Promise<RunRow[]> => (judged ??= runPromptfoo({ folder, scratch, machine }));
  return {
    rows,
    verdictOf: async (name) => (await rows()).find((row) => row.caseId === name)?.success,
    judgementOf: async (name) => {
      const row = (await rows()).find((each) => each.caseId === name);
      if (row === undefined || row.errored === true || row.error !== undefined) return 'not judged';
      return row.success ? 'pass' : 'fail';
    },
    dispose: () => ports.fs.remove(scratch),
  };
}
