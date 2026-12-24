import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const assets = path.resolve(import.meta.dirname, '../../../assets');
const scratch = mkdtempSync(path.join(tmpdir(), 'shim-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const ECHO = `let text = '';
process.stdin.on('data', (chunk) => (text += chunk));
process.stdin.on('end', () => {
  if (process.argv.includes('fail')) process.exit(3);
  if (process.argv.includes('text')) return process.stdout.write('not json');
  process.stdout.write(JSON.stringify({ output: JSON.stringify({ argv: process.argv.slice(2), stdin: JSON.parse(text) }) }));
});
`;

async function shimIn(name: string, extraArgs: string[] = [], context: Record<string, unknown> = {}) {
  const folder = path.join(scratch, name);
  mkdirSync(folder, { recursive: true });
  for (const file of ['provider.mjs', 'judge.mjs', 'exchange.mjs'])
    copyFileSync(path.join(assets, file), path.join(folder, file));
  writeFileSync(path.join(folder, 'echo.mjs'), ECHO);
  const self = [process.execPath, path.join(folder, 'echo.mjs'), ...extraArgs];
  writeFileSync(
    path.join(folder, 'run.json'),
    JSON.stringify({
      repo: '/r',
      skillFolder: '/r/s',
      ref: 'abc',
      runId: 'a1b2c3d4',
      receiverPort: 49321,
      self,
      ...context,
    }),
  );
  const provider = (await import(path.join(folder, 'provider.mjs'))) as {
    default: new (options: unknown) => ShimProvider;
  };
  const judge = (await import(path.join(folder, 'judge.mjs'))) as { default: new (options: unknown) => ShimProvider };
  return { Provider: provider.default, Judge: judge.default };
}

interface ShimProvider {
  id(): string;
  callApi(prompt: string, context?: unknown): Promise<{ output?: string; error?: string }>;
}

describe('success cases', () => {
  it('names the provider for its agent and the judge for claude, as promptfoo labels them', async () => {
    // ARRANGE
    const { Provider, Judge } = await shimIn('ids');

    // ACT
    const ids = [new Provider({ config: { agent: 'fake' } }).id(), new Judge({}).id()];

    // ASSERT
    expect(ids).toEqual(['agent:fake', 'agent:claude-judge']);
  });

  it('names the judge provider for the CLI its config chooses', async () => {
    // ARRANGE
    const { Judge } = await shimIn('judge-ids');

    // ACT
    const ids = [new Judge({ config: { agent: 'copilot' } }).id(), new Judge({ config: { model: 'sonnet' } }).id()];

    // ASSERT
    expect(ids).toEqual(['agent:copilot-judge', 'agent:claude-judge']);
  });

  it('names the judge for copilot when the run context does and the config names none', async () => {
    // ARRANGE
    const { Judge } = await shimIn('copilot-judge', [], { judgeAgent: 'copilot' });

    // ACT
    const ids = [new Judge({}).id(), new Judge({ config: { agent: 'claude' } }).id()];

    // ASSERT
    expect(ids).toEqual(['agent:copilot-judge', 'agent:claude-judge']);
  });

  it('runs <self> eval provider and hands it the call as JSON on stdin, with the run context and the trace', async () => {
    // ARRANGE
    const { Provider } = await shimIn('provider');
    const provider = new Provider({ config: { agent: 'fake' }, label: 'fake' });
    const context = { vars: { fixture: 'f' }, traceparent: '00-a-b-01', test: { metadata: { id: 'ECHO01' } } };

    // ACT
    const answer = await provider.callApi('hello', context);

    // ASSERT
    const sent = JSON.parse(answer.output ?? '{}');
    expect(sent.argv).toEqual(['eval', 'provider']);
    expect(sent.stdin).toMatchObject({
      run: { runId: 'a1b2c3d4', ref: 'abc' },
      options: { config: { agent: 'fake' }, label: 'fake' },
      prompt: 'hello',
      context: { vars: { fixture: 'f' }, traceparent: '00-a-b-01', test: { metadata: { id: 'ECHO01' } } },
      occurrence: 0,
    });
  });

  it('counts the repeats of one case, so a re-grade can hand each its own stored row', async () => {
    // ARRANGE
    const { Provider } = await shimIn('occurrence');
    const provider = new Provider({ config: { agent: 'fake' } });
    const contextOf = (id: string, repeat: number) => ({
      vars: { fixture: 'f', __repeatIndex: repeat },
      test: { metadata: { id } },
    });
    const contexts = [contextOf('ECHO01', 0), contextOf('ECHO01', 1), contextOf('ECHO02', 0)];

    // ACT
    const answers = [];
    for (const context of contexts) answers.push(await provider.callApi('p', context));

    // ASSERT
    const sent = answers.map((answer) => JSON.parse(answer.output ?? '{}').stdin);
    expect(sent.map(({ occurrence }) => occurrence)).toEqual([0, 1, 0]);
    expect(sent.map(({ context }) => context.vars)).toEqual(contexts.map(({ vars }) => vars));
  });

  it('runs <self> eval judge for the judge', async () => {
    // ARRANGE
    const { Judge } = await shimIn('judge');

    // ACT
    const answer = await new Judge({ config: { model: 'sonnet' } }).callApi('grade');

    // ASSERT
    const sent = JSON.parse(answer.output ?? '{}');
    expect([sent.argv, sent.stdin]).toEqual([
      ['eval', 'judge'],
      { options: { config: { model: 'sonnet' } }, prompt: 'grade' },
    ]);
  });
});

describe('failure cases', () => {
  it('answers with an error when the eval process exits non-zero', async () => {
    // ARRANGE
    const { Provider } = await shimIn('failing', ['fail']);

    // ACT
    const answer = await new Provider({ config: { agent: 'fake' } }).callApi('p');

    // ASSERT
    expect(answer.error).toContain('exited with 3');
  });

  it('answers with an error when the eval process prints text that is not JSON', async () => {
    // ARRANGE
    const { Provider } = await shimIn('texty', ['text']);

    // ACT
    const answer = await new Provider({ config: { agent: 'fake' } }).callApi('p');

    // ASSERT
    expect(answer.error).toContain('not JSON');
  });
});

describe('edge cases', () => {
  it('answers with an error when the eval executable cannot start', async () => {
    // ARRANGE
    const folder = path.join(scratch, 'missing');
    mkdirSync(folder, { recursive: true });
    for (const file of ['provider.mjs', 'exchange.mjs']) copyFileSync(path.join(assets, file), path.join(folder, file));
    writeFileSync(
      path.join(folder, 'run.json'),
      JSON.stringify({
        repo: '/r',
        skillFolder: '/r/s',
        ref: 'a',
        runId: 'b',
        receiverPort: 49321,
        self: ['/no/such/binary'],
      }),
    );
    const { default: Provider } = (await import(path.join(folder, 'provider.mjs'))) as {
      default: new (options: unknown) => ShimProvider;
    };

    // ACT
    const answer = await new Provider({ config: { agent: 'fake' } }).callApi('p');

    // ASSERT
    expect(answer.error).toContain('cannot start');
  });
});
