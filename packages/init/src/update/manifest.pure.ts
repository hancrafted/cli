import type { LabelsRecord, Manifest, Recorded } from './manifest.types.ts';
import type { BlockComment, Digest, PartKey } from './part.types.ts';
import { isVersion, writerIsAhead } from './writer.pure.ts';

class ManifestError extends Error {
  constructor(message: string) {
    super(`manifest: ${message}`);
    this.name = 'ManifestError';
  }
}

export class ManifestAheadError extends Error {
  readonly writer: string;

  constructor(writer: string, binary: string, advice = '') {
    super(`manifest: last updated by hancrafted ${writer}; this binary is ${binary}${advice}`);
    this.name = 'ManifestAheadError';
    this.writer = writer;
  }
}

export const MANIFEST_PATH = '.hancrafted/manifest.json';

const SCHEMA = 1;

const FRESH_SETUP = `For a fresh setup, copy the skills you edited out of .agents/skills, set aside only ${MANIFEST_PATH}, commit and run \`hancrafted init\`.`;

const DIGEST = /^sha256:[0-9a-f]{64}$/;
const PART_KEY = /^(?:file|block|json|jsonItem|line|link|skill|yaml):./;

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

function digestField(raw: Raw, field: 'digest' | 'labels' | 'pending', key: string): Digest | undefined {
  const value = raw[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !DIGEST.test(value))
    throw new ManifestError(`${key}: ${field} is not a sha256 digest`);
  return value as Digest;
}

function rejectUnknown(raw: Raw, allowed: readonly string[], where: string): void {
  const extra = Object.keys(raw).filter((field) => !allowed.includes(field));
  if (extra.length > 0) throw new ManifestError(`${where}unknown field ${extra.join(', ')}`);
}

function parseKept(raw: Raw, key: string): Recorded {
  if ('digest' in raw) throw new ManifestError(`${key}: a kept part carries no digest`);
  return { policy: 'kept' };
}

const COMMENTS: readonly unknown[] = ['html', 'hash'];

function commentField(raw: Raw, key: string): BlockComment | undefined {
  if (raw.comment === undefined) return undefined;
  if (!key.startsWith('block:')) throw new ManifestError(`${key}: only a block part has a comment style`);
  if (!COMMENTS.includes(raw.comment)) throw new ManifestError(`${key}: comment is not html or hash`);
  return raw.comment as BlockComment;
}

type WrittenPolicy = 'tool' | 'seed' | 'union';

const WRITTEN_POLICIES: readonly unknown[] = ['tool', 'seed', 'union'];

function parseWritten(raw: Raw, policy: WrittenPolicy, key: string): Recorded {
  const digest = digestField(raw, 'digest', key);
  if (digest === undefined) throw new ManifestError(`${key}: a ${policy} part needs a digest`);
  const comment = commentField(raw, key);
  return { policy, digest, ...(comment === undefined ? {} : { comment }) };
}

function parseRecorded(key: string, raw: unknown): Recorded {
  if (!isRaw(raw)) throw new ManifestError(`${key}: not an object`);
  rejectUnknown(raw, ['policy', 'digest', 'comment'], `${key}: `);
  if (raw.policy === 'kept') return parseKept(raw, key);
  if (!WRITTEN_POLICIES.includes(raw.policy)) {
    throw new ManifestError(`${key}: unknown policy ${JSON.stringify(raw.policy)}`);
  }
  return parseWritten(raw, raw.policy as WrittenPolicy, key);
}

function labelsField(raw: Raw): LabelsRecord | undefined {
  if (!isRaw(raw.labels)) return digestField(raw, 'labels', 'labels');
  rejectUnknown(raw.labels, ['pending'], 'labels: ');
  const pending = digestField(raw.labels, 'pending', 'labels');
  if (pending === undefined) throw new ManifestError('labels: pending is not a sha256 digest');
  return { pending };
}

function checkHeader(raw: Raw): string {
  if (raw.schema !== SCHEMA) {
    throw new ManifestError(`schema is not ${SCHEMA}, the only one this binary reads. ${FRESH_SETUP}`);
  }
  if (typeof raw.writer !== 'string' || !isVersion(raw.writer))
    throw new ManifestError('writer is not a version like 1.2.3');
  return raw.writer;
}

function parseJson(text: string): Raw {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new ManifestError(`not valid JSON (${(cause as Error).message})`);
  }
  if (!isRaw(raw)) throw new ManifestError('not an object');
  return raw;
}

function refuseAhead(raw: Raw, binary: string): void {
  const { writer } = raw;
  if (typeof writer === 'string' && isVersion(writer) && writerIsAhead(writer, binary)) {
    throw new ManifestAheadError(writer, binary, raw.schema === SCHEMA ? '' : `. ${FRESH_SETUP}`);
  }
}

export function parseManifest(text: string, binary: string): Manifest {
  const raw = parseJson(text);
  refuseAhead(raw, binary);
  const writer = checkHeader(raw);
  rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels'], '');
  if (!isRaw(raw.parts)) throw new ManifestError('parts is not an object');
  const parts: Record<PartKey, Recorded> = {};
  for (const [key, value] of Object.entries(raw.parts)) {
    if (!PART_KEY.test(key)) throw new ManifestError(`${key}: not a part key`);
    parts[key as PartKey] = parseRecorded(key, value);
  }
  const labels = labelsField(raw);
  return { schema: 1, writer, parts, ...(labels === undefined ? {} : { labels }) };
}

function earlierManifest(text: string, binary: string): Manifest['parts'] {
  const raw = parseJson(text);
  refuseAhead(raw, binary);
  return raw.schema === SCHEMA && raw.parts === undefined ? {} : parseManifest(text, binary).parts;
}

export function parseEarlierParts(text: string, binary: string): Manifest['parts'] {
  try {
    return earlierManifest(text, binary);
  } catch (error) {
    if (!(error instanceof ManifestError) || error.message.endsWith(FRESH_SETUP)) throw error;
    throw new Error(`${error.message}. ${FRESH_SETUP}`, { cause: error });
  }
}

const byCodeUnit = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

const ordered = (recorded: Recorded): Recorded =>
  recorded.policy === 'kept'
    ? { policy: 'kept' }
    : {
        ...(recorded.comment === undefined ? {} : { comment: recorded.comment }),
        digest: recorded.digest,
        policy: recorded.policy,
      };

export function serializeManifest(manifest: Manifest): string {
  const parts = Object.fromEntries(
    Object.keys(manifest.parts)
      .sort(byCodeUnit)
      .map((key) => [key, ordered(manifest.parts[key as PartKey])]),
  );
  const labels = manifest.labels === undefined ? {} : { labels: manifest.labels };
  return `${JSON.stringify({ ...labels, parts, schema: manifest.schema, writer: manifest.writer }, null, 2)}\n`;
}
