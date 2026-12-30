import type { Clock } from '@hancrafted/kernel';
import type { JevAccess, LabelClassifier } from './classifier.types.ts';
import { classificationOf, JEV_MODEL, questionsOf, requestBody } from './jev.pure.ts';

const ENDPOINT = 'https://router.requesty.ai/v1/systemone';

const LIMIT_RETRIES = 3;

const FAULT_RETRIES = 1;

const LONGEST_WAIT_SECONDS = 600;

const REQUEST_LIMIT_SECONDS = 60;

const SLOW = `requesty.ai did not answer within ${REQUEST_LIMIT_SECONDS} seconds`;

interface Access {
  readonly fetch: typeof fetch;
  readonly apiKey: string;
  readonly clock: Clock;
  readonly stopAfter: JevAccess['stopAfter'];
}

interface Reply {
  readonly status: number;
  readonly retryAfter: string;
  readonly text: string;
}

interface Exchange {
  readonly access: Access;
  readonly body: string;
  milliseconds: number;
}

function secondsToWait(retryAfter: string, { clock }: Access): number {
  if (/^\d+$/.test(retryAfter)) return Number(retryAfter);
  const until = Date.parse(retryAfter);
  return Number.isNaN(until) ? 1 : Math.max(0, Math.ceil((until - clock.now()) / 1_000));
}

const isTimeout = (error: unknown): boolean => error instanceof Error && error.name === 'TimeoutError';

async function request({ fetch: send, apiKey, stopAfter }: Access, body: string): Promise<Reply | 'timeout'> {
  try {
    const response = await send(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body,
      redirect: 'error',
      signal: stopAfter(REQUEST_LIMIT_SECONDS * 1_000),
    });
    const { status, headers } = response;
    return { status, retryAfter: headers.get('Retry-After') ?? '', text: await response.text() };
  } catch (error) {
    if (isTimeout(error)) return 'timeout';
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`the request to requesty.ai failed: ${reason}`, { cause: error });
  }
}

async function timed(exchange: Exchange): Promise<Reply | 'timeout'> {
  const { access, body } = exchange;
  const started = access.clock.now();
  try {
    return await request(access, body);
  } finally {
    exchange.milliseconds += access.clock.now() - started;
  }
}

const isFault = (reply: Reply | 'timeout'): boolean => reply === 'timeout' || reply.status >= 500;

const isGood = ({ status }: Reply): boolean => status >= 200 && status < 300;

interface Tried {
  readonly faults: number;
  readonly limits: number;
}

function secondsToRetry(reply: Reply | 'timeout', { faults, limits }: Tried, access: Access): number | undefined {
  if (reply === 'timeout' || isFault(reply)) return faults < FAULT_RETRIES ? 0 : undefined;
  if (reply.status !== 429 || limits === LIMIT_RETRIES) return undefined;
  const wait = secondsToWait(reply.retryAfter, access);
  return wait > LONGEST_WAIT_SECONDS ? undefined : wait;
}

async function replyTo(exchange: Exchange): Promise<Reply> {
  const { access } = exchange;
  let tried: Tried = { faults: 0, limits: 0 };
  for (;;) {
    const reply = await timed(exchange);
    if (reply !== 'timeout' && isGood(reply)) return reply;
    const wait = secondsToRetry(reply, tried, access);
    if (wait === undefined) throw new Error(reply === 'timeout' ? SLOW : `requesty.ai answered ${reply.status}`);
    tried = isFault(reply) ? { ...tried, faults: tried.faults + 1 } : { ...tried, limits: tried.limits + 1 };
    await access.clock.sleep(wait * 1_000);
  }
}

function documentIn({ text }: Reply): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('requesty.ai gave an answer that cannot be read');
  }
}

const withoutKey = (text: string, key: string): string => text.replaceAll(key, '[key]');

export function createJevClassifier(access: Access): LabelClassifier {
  return {
    model: JEV_MODEL,
    async classify(ticket, fields) {
      const questions = questionsOf(fields);
      const exchange: Exchange = { access, body: requestBody(ticket, questions), milliseconds: 0 };
      try {
        const reply = await replyTo(exchange);
        const classification = classificationOf(documentIn(reply), { fields, questions });
        return { ...classification, milliseconds: exchange.milliseconds };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const problems = [withoutKey(reason, access.apiKey)];
        return { kind: 'run-failed', problems, milliseconds: exchange.milliseconds };
      }
    },
  };
}
