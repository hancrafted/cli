import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { createJevClassifier } from './jev.impure.ts';

const KEY = 'sk-made-up-key';

const REQUEST_MILLISECONDS = 100;

const { fields } = configDocument() as TriageConfig;

const answers = (changes: object = {}) => ({
  q0: { type: 'choice', choice: 'bug' },
  q1: { type: 'noul', noul: 0.5 },
  q2: { type: 'noul', noul: 0.49 },
  q3: { type: 'noul', noul: 0 },
  q4: { type: 'noul', noul: 1 },
  ...changes,
});

const good = (changes: object = {}) =>
  Response.json({ answers: answers(changes), usage: { input_tokens: 7, output_tokens: 0 } });

const timeout = () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));

type Reply = () => Response | Promise<Response>;

const later =
  (after: string): Reply =>
  () =>
    new Response('', { status: 429, headers: { 'Retry-After': after } });

const broken =
  (status: number): Reply =>
  () =>
    new Response(`<html>${KEY} secret page</html>`, { status });

async function classify(...replies: readonly Reply[]) {
  const { clock } = memoryPorts();
  const asked: RequestInit[] = [];
  const started = clock.now();
  const limits: number[] = [];
  const stopAfter = (milliseconds: number) => {
    limits.push(milliseconds);
    return new AbortController().signal;
  };
  const request: typeof fetch = async (_url, init) => {
    asked.push(init ?? {});
    await clock.sleep(REQUEST_MILLISECONDS);
    return (replies[asked.length - 1] ?? good)();
  };
  const actual = await createJevClassifier({ fetch: request, apiKey: KEY, clock, stopAfter }).classify(
    waitingTicket(),
    fields,
  );
  return { actual, asked, limits, waited: clock.now() - started - asked.length * REQUEST_MILLISECONDS };
}

const bodyOf = ({ body }: RequestInit) =>
  JSON.parse(body as string) as { model: string; state: string; questions: Record<string, { type: string }> };

describe('success cases', () => {
  it('names the choice and each value from a probability of 0.5', async () => {
    // ARRANGE
    const labels = { type: ['bug'], domain: ['markdown'], concern: ['security'] };
    // ACT
    const { actual } = await classify(good);
    // ASSERT
    expect(actual).toEqual({
      kind: 'answered',
      labels,
      usage: { inputTokens: 7, outputTokens: 0 },
      milliseconds: REQUEST_MILLISECONDS,
    });
  });

  it('asks one choice for a field with one value and one yes or no for each other value', async () => {
    // ARRANGE
    const state = [waitingTicket().title, waitingTicket().body, 'It also takes 40 seconds.'].join('\n\n');
    // ACT
    const { asked } = await classify(good);
    const { model, questions, ...body } = bodyOf(asked[0] ?? {});
    // ASSERT
    expect([model, body.state]).toEqual(['typesafe/jev-1.14.0', state]);
    expect(questions.q0).toMatchObject({ criteria: { bug: 'a broken promise', feature: 'new behaviour' } });
    expect(Object.values(questions).map(({ type }) => type)).toEqual(['choice', 'noul', 'noul', 'noul', 'noul']);
  });

  it('follows no redirect and stops a request after 60 seconds', async () => {
    // ARRANGE
    const expected = { method: 'POST', redirect: 'error', signal: expect.any(AbortSignal) };
    // ACT
    const { asked, limits } = await classify(good);
    // ASSERT
    expect(asked).toEqual([expect.objectContaining(expected)]);
    expect(limits).toEqual([60_000]);
  });

  it('waits as Retry-After says and does not count the wait as duration', async () => {
    // ARRANGE
    const expected = { labels: expect.anything(), milliseconds: 2 * REQUEST_MILLISECONDS };
    // ACT
    const { actual, waited } = await classify(later('7'), good);
    // ASSERT
    expect([waited, actual]).toEqual([7_000, expect.objectContaining(expected)]);
  });

  it.each([
    ['a status of 500', broken(500)],
    ['a status of 503', broken(503)],
    ['a timeout', timeout],
  ])('tries once more after %s', async (_what, reply) => {
    // ARRANGE
    const labels = { type: ['bug'], domain: ['markdown'], concern: ['security'] };
    // ACT
    const { actual, asked } = await classify(reply, good);
    // ASSERT
    expect([asked.length, actual.labels]).toEqual([2, labels]);
  });
});

describe('failure cases', () => {
  it.each([
    ['429 more than three times', later('7'), 4, 21_000, 'requesty.ai answered 429'],
    ['429 with a wait above 10 minutes', later('601'), 1, 0, 'requesty.ai answered 429'],
    ['400', broken(400), 1, 0, 'requesty.ai answered 400'],
    ['502 twice', broken(502), 2, 0, 'requesty.ai answered 502'],
  ])('gives up after %s', async (_what, ...[reply, count, wait, problem]) => {
    // ARRANGE
    const replies = Array.from({ length: 9 }, () => reply);
    // ACT
    const { actual, asked, waited } = await classify(...replies);
    // ASSERT
    expect([actual.problems, asked.length, waited]).toEqual([[problem], count, wait]);
  });

  it('gives up after two timeouts', async () => {
    // ARRANGE
    const expected = ['requesty.ai did not answer within 60 seconds'];
    // ACT
    const { actual, asked } = await classify(timeout, timeout, good);
    // ASSERT
    expect([actual.problems, asked.length]).toEqual([expected, 2]);
  });

  it('gives a fixed text for an answer that cannot be read, and no part of it', async () => {
    // ARRANGE
    const page = () => new Response(`<html>${KEY} secret page</html>`);
    const expected = ['requesty.ai gave an answer that cannot be read'];
    // ACT
    const { actual } = await classify(page);
    // ASSERT
    expect(actual.problems).toEqual(expected);
  });

  it.each([
    ['no probability', { q1: { type: 'noul' } }, 'Jev gave no probability'],
    ['a probability above 1', { q1: { type: 'noul', noul: 73 } }, 'Jev gave no probability'],
    ['a probability below 0', { q1: { type: 'noul', noul: -0.1 } }, 'Jev gave no probability'],
    ['an unknown choice', { q0: { type: 'choice', choice: 'chore' } }, 'Jev gave no choice that the field has'],
    ['a refusal', { q4: { type: 'refusal', noul: 1 } }, 'Jev refused to answer'],
  ])('names nothing for %s and keeps the usage', async (_what, changes, problem) => {
    // ARRANGE
    const expected = { kind: 'refused', problems: [problem], usage: { inputTokens: 7, outputTokens: 0 } };
    // ACT
    const { actual } = await classify(() => good(changes));
    // ASSERT
    expect(actual).toEqual({ ...expected, milliseconds: REQUEST_MILLISECONDS });
  });

  it('puts the key into no problem, however often the reason holds it', async () => {
    // ARRANGE
    const refuse = () => Promise.reject(new TypeError(`invalid header "${KEY}" "${KEY}"`));
    // ACT
    const { actual, asked } = await classify(refuse);
    // ASSERT
    expect(actual.problems).toEqual(['the request to requesty.ai failed: invalid header "[key]" "[key]"']);
    expect(asked).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it('names none where no value of a field with some or none applies', async () => {
    // ARRANGE
    const nothing = { q1: { type: 'noul', noul: 0.499 }, q4: { type: 'noul', noul: 0.1 } };
    // ACT
    const { actual } = await classify(() => good(nothing));
    // ASSERT
    expect(actual.labels).toEqual({ type: ['bug'], domain: ['none'], concern: [] });
  });

  it.each([
    ['a date', 'Thu, 01 Jan 1970 00:00:05 GMT', 5_000],
    ['a date that is over', 'Thu, 01 Jan 1970 00:00:00 GMT', 0],
    ['nothing that it can read', 'soon', 1_000],
  ])('waits for a Retry-After with %s', async (_what, header, expected) => {
    // ARRANGE
    const reply = later(header);
    // ACT
    const { waited } = await classify(reply, good);
    // ASSERT
    expect(waited).toBe(expected);
  });

  it('reports no usage where the answer holds none', async () => {
    // ARRANGE
    const silent = () => Response.json({ answers: answers() });
    // ACT
    const { actual } = await classify(silent);
    // ASSERT
    expect(actual).not.toHaveProperty('usage');
  });
});
