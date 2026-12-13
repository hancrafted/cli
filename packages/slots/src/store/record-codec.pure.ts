import type {
  AbsolutePath,
  EpochMilliseconds,
  LeaseId,
  LeaseOwner,
  SlotPriority,
  SlotRequest,
} from '@hancrafted/kernel';
import type { Holding, LeaseRecord, RecordBase, Resource, TicketRecord } from './records.types.ts';

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isPriority = (value: unknown): value is SlotPriority =>
  value === 'push' || value === 'commit' || value === 'other';
const isStamp = (value: unknown): value is EpochMilliseconds => isCount(value);
const isResource = (value: unknown): value is Resource => isText(value) && /^(port:\d+|tool:.+)$/.test(value);

function ownerOf(value: unknown): LeaseOwner | undefined {
  if (!isFields(value) || !isText(value.repo) || !isText(value.worktree) || !isText(value.label)) return undefined;
  const session = isText(value.session) ? { session: value.session } : {};
  const [repo, worktree] = [value.repo as AbsolutePath, value.worktree as AbsolutePath];
  return { repo, worktree, label: value.label, ...session };
}

function holdingOf(value: unknown): Holding | undefined {
  if (!isFields(value)) return undefined;
  if (value.kind === 'cpu' && isCount(value.cpu)) return { kind: 'cpu', cpu: value.cpu };
  if (value.kind === 'exclusive' && isResource(value.resource)) return { kind: 'exclusive', resource: value.resource };
  return undefined;
}

function cpuRequestOf(value: Fields): SlotRequest | undefined {
  if (!isCount(value.minimum) || !isCount(value.maximum)) return undefined;
  const priority = isPriority(value.priority) ? { priority: value.priority } : {};
  return { kind: 'cpu', minimum: value.minimum, maximum: value.maximum, ...priority };
}

function requestOf(value: unknown): SlotRequest | undefined {
  if (!isFields(value)) return undefined;
  if (value.kind === 'cpu') return cpuRequestOf(value);
  const holding = holdingOf(value);
  return holding?.kind === 'exclusive' ? holding : undefined;
}

function parse(text: string): Fields | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isFields(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function decodeBase(fields: Fields | undefined): RecordBase | undefined {
  if (fields === undefined) return undefined;
  const { id, pid, heartbeatAt } = fields;
  const owner = ownerOf(fields.owner);
  if (!isText(id) || !isCount(pid) || owner === undefined || !isStamp(heartbeatAt)) return undefined;
  return { id: id as LeaseId, pid, owner, heartbeatAt };
}

export function decodeLease(text: string): LeaseRecord | undefined {
  const fields = parse(text);
  const base = decodeBase(fields);
  const holding = holdingOf(fields?.holding);
  const grantedAt = fields?.grantedAt;
  if (base === undefined || holding === undefined || !isStamp(grantedAt)) return undefined;
  return { ...base, holding, grantedAt };
}

export function decodeTicket(text: string): TicketRecord | undefined {
  const fields = parse(text);
  const base = decodeBase(fields);
  const request = requestOf(fields?.request);
  const createdAt = fields?.createdAt;
  if (base === undefined || request === undefined || !isStamp(createdAt)) return undefined;
  return { ...base, request, createdAt };
}

export function encode(record: LeaseRecord | TicketRecord): string {
  return JSON.stringify(record);
}
