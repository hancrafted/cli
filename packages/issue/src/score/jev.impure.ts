import type { Clock } from '@hancrafted/kernel';
import type { LabelClassifier } from './classifier.types.ts';
import { classificationOf, questionsOf, requestBody } from './jev.pure.ts';

const ENDPOINT = 'https://router.requesty.ai/v1/systemone';

const RETRIES = 3;

const LONGEST_WAIT_SECONDS = 600;

const LIMIT_MILLISECONDS = 60_000;

interface Access {
  readonly fetch: typeof fetch;
  readonly apiKey: string;
  readonly clock: Clock;
}

function secondsToWait(response: Response, { clock }: Access): number {
  const header = response.headers.get('Retry-After') ?? '';
  if (/^\d+$/.test(header)) return Number(header);
  const until = Date.parse(header);
  return Number.isNaN(until) ? 1 : Math.max(0, Math.ceil((until - clock.now()) / 1_000));
}

async function send({ fetch: request, apiKey }: Access, body: string): Promise<Response> {
  try {
    return await request(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(LIMIT_MILLISECONDS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`the request to requesty.ai failed: ${reason}`, { cause: error });
  }
}

async function post(access: Access, body: string): Promise<unknown> {
  for (let tries = 0; ; tries += 1) {
    const response = await send(access, body);
    if (response.ok) return response.json();
    const wait = secondsToWait(response, access);
    if (response.status !== 429 || tries === RETRIES || wait > LONGEST_WAIT_SECONDS) {
      throw new Error(`requesty.ai answered ${response.status}`);
    }
    await access.clock.sleep(wait * 1_000);
  }
}

const withoutKey = (text: string, key: string): string => text.replaceAll(key, '[key]');

export function createJevClassifier(access: Access): LabelClassifier {
  return {
    async classify(ticket, fields) {
      const questions = questionsOf(fields);
      try {
        const answer = await post(access, requestBody(ticket, questions));
        return classificationOf(answer, { fields, questions });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { problems: [withoutKey(reason, access.apiKey)] };
      }
    },
  };
}
