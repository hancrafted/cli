import type { EpochMilliseconds, LeaseId, LeaseOwner, SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { Holding, LeaseRecord, MutexOwner, TicketRecord } from '../pool/pool.types.ts';

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isPriority = (value: unknown): value is SlotPriority =>
  value === 'push' || value === 'commit' || value === 'other';
const isResource = (value: unknown): value is string => isText(value) && /^(port:\d+|tool:.+)$/.test(value);

function ownerOf(value: unknown): LeaseOwner | undefined {
  if (!isFields(value) || !isText(value.repo) || !isText(value.worktree) || !isText(value.label)) return undefined;
  const session = isText(value.session) ? { session: value.session } : {};
  return { repo: value.repo, worktree: value.worktree, label: value.label, ...session } as LeaseOwner;
}

function holdingOf(value: unknown): Holding | undefined {
  if (!isFields(value)) return undefined;
  if (value.kind === 'cpu' && isCount(value.cpu)) return { kind: 'cpu', cpu: value.cpu };
  if (value.kind === 'exclusive' && isResource(value.resource)) {
    return { kind: 'exclusive', resource: value.resource as Extract<Holding, { kind: 'exclusive' }>['resource'] };
  }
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
  return holdingOf(value)?.kind === 'exclusive' ? (value as SlotRequest) : undefined;
}

function parse(text: string): Fields | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isFields(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function identity(fields: Fields): { id: LeaseId; pid: number; owner: LeaseOwner } | undefined {
  const owner = ownerOf(fields.owner);
  if (!isText(fields.id) || !isCount(fields.pid) || owner === undefined) return undefined;
  return { id: fields.id as LeaseId, pid: fields.pid, owner };
}

function stamp(fields: Fields, key: string): EpochMilliseconds | undefined {
  return isCount(fields[key]) ? (fields[key] as EpochMilliseconds) : undefined;
}

export function decodeLease(text: string): LeaseRecord | undefined {
  const fields = parse(text);
  if (fields === undefined) return undefined;
  const [who, holding] = [identity(fields), holdingOf(fields.holding)];
  const [grantedAt, heartbeatAt] = [stamp(fields, 'grantedAt'), stamp(fields, 'heartbeatAt')];
  if (who === undefined || holding === undefined || grantedAt === undefined || heartbeatAt === undefined) {
    return undefined;
  }
  return { ...who, holding, grantedAt, heartbeatAt };
}

export function decodeTicket(text: string): TicketRecord | undefined {
  const fields = parse(text);
  if (fields === undefined) return undefined;
  const [who, request] = [identity(fields), requestOf(fields.request)];
  const [createdAt, heartbeatAt] = [stamp(fields, 'createdAt'), stamp(fields, 'heartbeatAt')];
  if (who === undefined || request === undefined || createdAt === undefined || heartbeatAt === undefined) {
    return undefined;
  }
  return { ...who, request, createdAt, heartbeatAt };
}

export function decodeMutexOwner(text: string): MutexOwner | undefined {
  const fields = parse(text);
  if (fields === undefined || !isCount(fields.pid) || !isCount(fields.acquiredAt)) return undefined;
  return {
    pid: fields.pid,
    acquiredAt: fields.acquiredAt as EpochMilliseconds,
    token: isText(fields.token) ? fields.token : undefined,
  };
}

export function encode(record: LeaseRecord | TicketRecord | MutexOwner): string {
  return JSON.stringify(record);
}
