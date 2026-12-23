import { claudeSpec } from '../adapters/claude.ts';
import { copilotSpec } from '../adapters/copilot.ts';
import { isRecord } from '../guards.pure.ts';
import type { AgentSettings } from '../settings.types.ts';
import type { SkillCollection } from '../skill-install.types.ts';

const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const EFFORTS: Record<AgentName, readonly string[]> = {
  claude: claudeSpec.efforts,
  copilot: copilotSpec.efforts,
  fake: [],
};

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly skills?: SkillCollection;
  readonly baselineFor?: string;
  readonly model?: string;
  readonly effort?: string;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const effortFits = (agent: AgentName, effort: unknown): boolean =>
  effort === undefined || EFFORTS[agent].some((level) => level === effort);

const isSkillName = (value: unknown): value is string => typeof value === 'string' && /^[\w-]+$/.test(value);

const isFolderSegment = (segment: string): boolean => /^[\w.-]+$/.test(segment) && !/^\.+$/.test(segment);

const isRepositoryFolder = (value: unknown): value is string =>
  typeof value === 'string' && value.split('/').every(isFolderSegment);

interface RawCollection {
  readonly from: string;
  readonly except?: readonly string[];
}

const isExceptList = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) && value.every(isSkillName));

const isCollection = (value: unknown): value is RawCollection =>
  isRecord(value) && isRepositoryFolder(value.from) && isExceptList(value.except);

const namesOneInstall = (skill: unknown, skills: unknown): boolean =>
  skills === undefined ? skill === undefined || isSkillName(skill) : skill === undefined && isCollection(skills);

const isOptionalLabel = (value: unknown): boolean => value === undefined || (typeof value === 'string' && value !== '');

interface RawProviderConfig {
  readonly agent: AgentName;
  readonly skill?: unknown;
  readonly skills?: RawCollection;
  readonly baselineFor?: unknown;
  readonly model?: unknown;
  readonly effort?: unknown;
}

const isValidConfig = (value: unknown): value is RawProviderConfig =>
  isRecord(value) &&
  isAgentName(value.agent) &&
  namesOneInstall(value.skill, value.skills) &&
  isOptionalLabel(value.baselineFor) &&
  effortFits(value.agent, value.effort);

const collectionOf = ({ from, except }: RawCollection): SkillCollection => ({
  kind: 'collection',
  folder: from,
  except: except ?? [],
});

export function parseProviderConfig(value: unknown): ProviderConfig {
  if (!isValidConfig(value)) {
    throw new Error(
      `provider config needs agent (claude, copilot or fake), optionally either skill (a folder name under skills/) or skills ({ from: a folder of skills relative to the git top level, except: skill folder names }), optionally baselineFor (the label of the provider this one is the baseline of), and an effort the agent's CLI accepts (copilot: ${EFFORTS.copilot.join(', ')}; claude: ${EFFORTS.claude.join(', ')})`,
    );
  }
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(value.skills === undefined ? {} : { skills: collectionOf(value.skills) }),
    ...(typeof value.baselineFor === 'string' ? { baselineFor: value.baselineFor } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
  };
}

const SPECS = { claude: claudeSpec, copilot: copilotSpec } as const;

export const binaryFor = (agent: AgentName, settings: AgentSettings): string | undefined =>
  agent === 'fake' ? undefined : SPECS[agent].binary(settings);
