import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { prepareConfig } from './run-config.pure.ts';

const SHIMS = { provider: '/run/provider.mjs', judge: '/run/judge.mjs' };

const WITH_TRACING = `providers:
  - id: file://../../harness/promptfoo/provider.ts
    config:
      agent: fake
tracing:
  enabled: true
  otlp:
    http:
      enabled: true
      host: 127.0.0.1
`;

describe('success cases', () => {
  it('sets the receiver port of the run and points the provider at its shim', () => {
    // ARRANGE
    const receiverPort = 49_321;

    // ACT
    const prepared = prepareConfig(WITH_TRACING, { shims: SHIMS, receiverPort });

    // ASSERT
    const config = parse(prepared.text);
    expect(config.tracing.otlp.http).toEqual({ enabled: true, host: '127.0.0.1', port: 49_321 });
    expect(config.providers[0].id).toBe('file:///run/provider.mjs');
    expect(prepared.agents).toEqual(['fake']);
  });

  it('replaces a port the config names, so no run keeps a fixed port', () => {
    // ARRANGE
    const fixed = WITH_TRACING.replace('host: 127.0.0.1', 'host: 127.0.0.1\n      port: 4318');

    // ACT
    const prepared = prepareConfig(fixed, { shims: SHIMS, receiverPort: 49_322 });

    // ASSERT
    expect(parse(prepared.text).tracing.otlp.http.port).toBe(49_322);
  });
});

describe('failure cases', () => {
  it('adds no receiver to a config that has no tracing block', () => {
    // ARRANGE
    const untraced = 'providers:\n  - id: file://../../harness/promptfoo/provider.ts\n    config:\n      agent: fake\n';

    // ACT
    const prepared = prepareConfig(untraced, { shims: SHIMS, receiverPort: 49_321 });

    // ASSERT
    expect(parse(prepared.text)).not.toHaveProperty('tracing');
  });
});

describe('edge cases', () => {
  it('gives two runs of one config two different ports', () => {
    // ARRANGE
    const ports = [49_321, 49_322];

    // ACT
    const texts = ports.map((receiverPort) => prepareConfig(WITH_TRACING, { shims: SHIMS, receiverPort }).text);

    // ASSERT
    expect(texts[0]).not.toBe(texts[1]);
  });
});
