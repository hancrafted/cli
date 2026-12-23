import { isNode, parseDocument, visit, type Document, type YAMLMap } from 'yaml';
import type { SkillCollection } from '../skill-install.types.ts';
import { parseProviderConfig, type AgentName, type ProviderConfig } from './agent-choice.ts';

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
}

export interface ConfiguredProvider {
  readonly agent: AgentName;
  readonly label?: string;
  readonly id: string;
  readonly skills?: SkillCollection;
  readonly baselineFor?: string;
}

export interface PreparedConfig {
  readonly text: string;
  readonly providers: readonly ConfiguredProvider[];
}

const RECEIVER_PATH = ['tracing', 'otlp', 'http'];

const isId = (value: unknown, id: string, suffix: string): value is string =>
  value === id || (typeof value === 'string' && value.startsWith(FILE_PREFIX) && value.endsWith(suffix));

function configOf(document: Document, map: YAMLMap): unknown {
  const config = map.get('config', true);
  return isNode(config) ? config.toJS(document) : config;
}

const configured = (
  { agent, skills, baselineFor }: ProviderConfig,
  id: string,
  label: unknown,
): ConfiguredProvider => ({
  agent,
  id,
  ...(typeof label === 'string' ? { label } : {}),
  ...(skills === undefined ? {} : { skills }),
  ...(baselineFor === undefined ? {} : { baselineFor }),
});

function addHook(document: Document, hook: string): void {
  const configured = document.get('extensions', true);
  const extensions = isNode(configured) ? (configured.toJS(document) as string[]) : [];
  document.set('extensions', [...extensions, `${FILE_PREFIX}${hook}:beforeAll`]);
}

export function prepareConfig(configText: string, { shims, receiverPort }: ConfigInputs): PreparedConfig {
  const document = parseDocument(configText);
  if (document.hasIn(RECEIVER_PATH)) document.setIn([...RECEIVER_PATH, 'port'], receiverPort);
  const providers: ConfiguredProvider[] = [];
  visit(document, {
    Map(_, map) {
      const id = map.get('id');
      if (isId(id, PROVIDER_ID, PROVIDER_SUFFIX)) {
        const label = map.get('label');
        const shim = `${FILE_PREFIX}${shims.provider}`;
        providers.push(configured(parseProviderConfig(configOf(document, map)), shim, label));
        map.set('id', shim);
      } else if (isId(id, JUDGE_ID, JUDGE_SUFFIX)) map.set('id', `${FILE_PREFIX}${shims.judge}`);
    },
  });
  if (providers.some(({ baselineFor }) => baselineFor !== undefined)) addHook(document, shims.baselineCases);
  return { text: document.toString(), providers };
}
