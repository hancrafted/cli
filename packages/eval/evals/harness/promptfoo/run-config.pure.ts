import { isNode, parseDocument, visit, type Document, type YAMLMap } from 'yaml';
import type { SkillCollection } from '../skill-install.types.ts';
import { parseProviderConfig, type AgentName, type ProviderConfig } from './agent-choice.ts';
import { parseJudgeConfig, type JudgeConfig } from './judge-config.pure.ts';
import type { CliChoice, Variant } from '../variant.types.ts';
import { variantNamed, withChoice } from '../variants.pure.ts';

const FILE_PREFIX = 'file://';
const PROVIDER_ID = 'hancrafted:provider';
const JUDGE_ID = 'hancrafted:judge';
const PROVIDER_SUFFIX = 'harness/promptfoo/provider.ts';
const JUDGE_SUFFIX = 'harness/promptfoo/judge-provider.ts';

export interface Shims {
  readonly provider: string;
  readonly judge: string;
  readonly baselineCases: string;
}

export interface ConfigInputs {
  readonly shims: Shims;
  readonly receiverPort: number;
  readonly variant?: string;
}

export interface ConfiguredProvider {
  readonly agent: AgentName;
  readonly label?: string;
  readonly id: string;
  readonly model?: string;
  readonly effort?: string;
  readonly skills?: SkillCollection;
  readonly baselineFor?: string;
}

export interface PreparedConfig {
  readonly text: string;
  readonly providers: readonly ConfiguredProvider[];
  readonly judges: readonly JudgeConfig[];
  readonly declaresVariants: boolean;
}

const RECEIVER_PATH = ['tracing', 'otlp', 'http'];

const isId = (value: unknown, id: string, suffix: string): value is string =>
  value === id || (typeof value === 'string' && value.startsWith(FILE_PREFIX) && value.endsWith(suffix));

function configOf(document: Document, map: YAMLMap): unknown {
  const config = map.get('config', true);
  return isNode(config) ? config.toJS(document) : config;
}

const configured = (
  { agent, model, effort, skills, baselineFor }: ProviderConfig,
  id: string,
  label: unknown,
): ConfiguredProvider => ({
  agent,
  id,
  ...(typeof label === 'string' ? { label } : {}),
  ...(model === undefined ? {} : { model }),
  ...(effort === undefined ? {} : { effort }),
  ...(skills === undefined ? {} : { skills }),
  ...(baselineFor === undefined ? {} : { baselineFor }),
});

function addHook(document: Document, hook: string): void {
  const configured = document.get('extensions', true);
  const extensions = isNode(configured) ? (configured.toJS(document) as string[]) : [];
  document.set('extensions', [...extensions, `${FILE_PREFIX}${hook}:beforeAll`]);
}

const VARIANTS_KEY = 'variants';

function takeVariant(document: Document, name: string | undefined): Variant | undefined {
  const declared = document.get(VARIANTS_KEY, true);
  const variants = isNode(declared) ? declared.toJS(document) : declared;
  document.delete(VARIANTS_KEY);
  return name === undefined ? undefined : variantNamed(variants, name);
}

interface Rewrite {
  readonly document: Document;
  readonly shims: Shims;
  readonly variant: Variant | undefined;
}

function chosenConfig(document: Document, map: YAMLMap, choice: CliChoice | undefined): unknown {
  const config = configOf(document, map);
  if (choice === undefined) return config;
  const chosen = withChoice(config, choice);
  map.set('config', chosen);
  return chosen;
}

function rewriteProvider({ document, shims, variant }: Rewrite, map: YAMLMap): ConfiguredProvider {
  const shim = `${FILE_PREFIX}${shims.provider}`;
  const config = parseProviderConfig(chosenConfig(document, map, variant?.agent));
  const provider = configured(config, shim, map.get('label'));
  map.set('id', shim);
  return provider;
}

function rewriteJudge({ document, shims, variant }: Rewrite, map: YAMLMap): JudgeConfig {
  if (variant !== undefined && variant.judge === undefined) {
    throw new Error('the config has a judge, so its variant has to name one under judge');
  }
  const judge = parseJudgeConfig(chosenConfig(document, map, variant?.judge));
  map.set('id', `${FILE_PREFIX}${shims.judge}`);
  return judge;
}

export function prepareConfig(configText: string, { shims, receiverPort, variant }: ConfigInputs): PreparedConfig {
  const document = parseDocument(configText);
  if (document.hasIn(RECEIVER_PATH)) document.setIn([...RECEIVER_PATH, 'port'], receiverPort);
  const declaresVariants = document.has(VARIANTS_KEY);
  const rewrite = { document, shims, variant: takeVariant(document, variant) };
  const providers: ConfiguredProvider[] = [];
  const judges: JudgeConfig[] = [];
  visit(document, {
    Map(_, map) {
      const id = map.get('id');
      if (isId(id, PROVIDER_ID, PROVIDER_SUFFIX)) providers.push(rewriteProvider(rewrite, map));
      else if (isId(id, JUDGE_ID, JUDGE_SUFFIX)) judges.push(rewriteJudge(rewrite, map));
    },
  });
  if (providers.some(({ baselineFor }) => baselineFor !== undefined)) addHook(document, shims.baselineCases);
  return { text: document.toString(), providers, judges, declaresVariants };
}
