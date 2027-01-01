import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { InvalidCall } from '../invalid-call.pure.ts';
import { prepareConfig } from './run-config.pure.ts';

const traitsOf = hostAgentHarness(memoryPorts()).traits;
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
    const prepared = prepareConfig(WITH_TRACING, { shims: SHIMS, receiverPort, traitsOf });

    // ASSERT
    const config = parse(prepared.text);
    expect(config.tracing.otlp.http).toEqual({ enabled: true, host: '127.0.0.1', port: 49_321 });
    expect(config.providers[0].id).toBe('file:///run/provider.mjs');
    expect(prepared.providers.map(({ agent }) => agent)).toEqual(['fake']);
  });

  it('points a provider named hancrafted:provider at its shim, and keeps its label and agent', () => {
    // ARRANGE
    const named = WITH_TRACING.replace('file://../../harness/promptfoo/provider.ts', 'hancrafted:provider').replace(
      'config:',
      'label: claude\n    config:',
    );

    // ACT
    const prepared = prepareConfig(named, { shims: SHIMS, receiverPort: 49_321, traitsOf });

    // ASSERT
    expect(prepared.providers).toEqual([{ agent: 'fake', label: 'claude', id: 'file:///run/provider.mjs' }]);
    expect(parse(prepared.text).providers[0].id).toBe('file:///run/provider.mjs');
  });

  it('points a judge named hancrafted:judge at its shim', () => {
    // ARRANGE
    const judged = `${WITH_TRACING}defaultTest:\n  options:\n    provider:\n      id: hancrafted:judge\n`;

    // ACT
    const prepared = prepareConfig(judged, { shims: SHIMS, receiverPort: 49_321, traitsOf });

    // ASSERT
    expect(parse(prepared.text).defaultTest.options.provider.id).toBe('file:///run/judge.mjs');
  });

  it('still points the old file:// provider and judge ids at their shims', () => {
    // ARRANGE
    const legacy = `${WITH_TRACING}defaultTest:\n  options:\n    provider:\n      id: file://../../harness/promptfoo/judge-provider.ts\n`;

    // ACT
    const prepared = prepareConfig(legacy, { shims: SHIMS, receiverPort: 49_321, traitsOf });

    // ASSERT
    const config = parse(prepared.text);
    expect(config.providers[0].id).toBe('file:///run/provider.mjs');
    expect(config.defaultTest.options.provider.id).toBe('file:///run/judge.mjs');
  });

  it('replaces a port the config names, so no run keeps a fixed port', () => {
    // ARRANGE
    const fixed = WITH_TRACING.replace('host: 127.0.0.1', 'host: 127.0.0.1\n      port: 4318');

    // ACT
    const prepared = prepareConfig(fixed, { shims: SHIMS, receiverPort: 49_322, traitsOf });

    // ASSERT
    expect(parse(prepared.text).tracing.otlp.http.port).toBe(49_322);
  });
});

describe('failure cases', () => {
  it('refuses a config that is no YAML, and names the file and the line', () => {
    // ARRANGE
    const broken = 'providers: [\n';

    // ACT
    const prepare = () => prepareConfig(broken, { shims: SHIMS, receiverPort: 0, traitsOf });

    // ASSERT
    expect(prepare).toThrow(InvalidCall);
    expect(prepare).toThrow(/^promptfooconfig\.yaml is not valid YAML: .* at line \d+, column \d+$/);
  });

  it('adds no receiver to a config that has no tracing block', () => {
    // ARRANGE
    const untraced = 'providers:\n  - id: file://../../harness/promptfoo/provider.ts\n    config:\n      agent: fake\n';

    // ACT
    const prepared = prepareConfig(untraced, { shims: SHIMS, receiverPort: 49_321, traitsOf });

    // ASSERT
    expect(parse(prepared.text)).not.toHaveProperty('tracing');
  });
});

describe('edge cases', () => {
  it('gives two runs of one config two different ports', () => {
    // ARRANGE
    const ports = [49_321, 49_322];

    // ACT
    const texts = ports.map(
      (receiverPort) => prepareConfig(WITH_TRACING, { shims: SHIMS, receiverPort, traitsOf }).text,
    );

    // ASSERT
    expect(texts[0]).not.toBe(texts[1]);
  });
});
