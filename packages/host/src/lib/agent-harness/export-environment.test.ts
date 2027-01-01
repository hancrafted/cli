import { describe, expect, it } from 'vitest';

import { exportEnvironment, receiverEndpoint } from './export-environment.pure.ts';

describe('success cases', () => {
  it('points a CLI at the run receiver on loopback and tags its spans with the run id', () => {
    // ARRANGE
    const runId = 'a1b2c3d4';
    const port = 49_321;
    const expected = {
      OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:49321',
      OTEL_RESOURCE_ATTRIBUTES: 'eval.run_id=a1b2c3d4',
    };

    // ACT
    const environment = exportEnvironment(runId, port);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('gives two runs two endpoints when they hold two ports', () => {
    // ARRANGE
    const ports = [49_321, 49_322];

    // ACT
    const endpoints = ports.map(receiverEndpoint);

    // ASSERT
    expect(new Set(endpoints).size).toBe(2);
  });
});

describe('failure cases', () => {
  it('leaves the run tag out when the run has no id', () => {
    // ARRANGE
    const runId = undefined;

    // ACT
    const environment = exportEnvironment(runId, 49_321);

    // ASSERT
    expect(environment).not.toHaveProperty('OTEL_RESOURCE_ATTRIBUTES');
    expect(environment).toHaveProperty('OTEL_EXPORTER_OTLP_ENDPOINT');
  });
});

describe('edge cases', () => {
  it('leaves the run tag out when the run id is empty', () => {
    // ARRANGE
    const runId = '';

    // ACT
    const environment = exportEnvironment(runId, 49_321);

    // ASSERT
    expect(environment).not.toHaveProperty('OTEL_RESOURCE_ATTRIBUTES');
  });
});
