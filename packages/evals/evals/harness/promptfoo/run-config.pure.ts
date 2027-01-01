import type { AgentName, AgentHarness } from '@hancrafted/kernel';
import { isNode, parseDocument, visit, type Document, type YAMLMap } from 'yaml';

import { InvalidCall } from '../invalid-call.pure.ts';
import { parseProviderConfig } from './agent-choice.ts';
import { CONFIG_FILE } from './suite-folder.pure.ts';

const FILE_PREFIX = 'file://';
const PROVIDER_ID = 'hancrafted:provider';
const JUDGE_ID = 'hancrafted:judge';
const PROVIDER_SUFFIX = 'harness/promptfoo/provider.ts';
const JUDGE_SUFFIX = 'harness/promptfoo/judge-provider.ts';

export interface Shims {
  readonly provider: string;
  readonly judge: string;
}

export interface ConfigInputs {
  readonly shims: Shims;
  readonly receiverPort: number;
  readonly traitsOf: AgentHarness['traits'];
}

export interface ConfiguredProvider {
  readonly agent: AgentName;
  readonly label?: string;
  readonly id: string;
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

export function prepareConfig(configText: string, { shims, receiverPort, traitsOf }: ConfigInputs): PreparedConfig {
  const document = parseDocument(configText);
  const [broken] = document.errors;
  if (broken !== undefined) {
    const [reason] = broken.message.split(':\n');
    throw new InvalidCall(`${CONFIG_FILE} is not valid YAML: ${reason}`);
  }
  if (document.hasIn(RECEIVER_PATH)) document.setIn([...RECEIVER_PATH, 'port'], receiverPort);
  const providers: ConfiguredProvider[] = [];
  visit(document, {
    Map(_, map) {
      const id = map.get('id');
      if (isId(id, PROVIDER_ID, PROVIDER_SUFFIX)) {
        const label = map.get('label');
        const shim = `${FILE_PREFIX}${shims.provider}`;
        const { agent } = parseProviderConfig(configOf(document, map), traitsOf);
        providers.push({ agent, id: shim, ...(typeof label === 'string' ? { label } : {}) });
        map.set('id', shim);
      } else if (isId(id, JUDGE_ID, JUDGE_SUFFIX)) map.set('id', `${FILE_PREFIX}${shims.judge}`);
    },
  });
  return { text: document.toString(), providers };
}
