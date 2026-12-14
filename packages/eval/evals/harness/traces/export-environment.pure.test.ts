import { describe, expect, it } from 'vitest';
import { exportEnvironment, RECEIVER_ENDPOINT } from './export-environment.pure.ts';

describe('success cases', () => {
  it('points a CLI at promptfoo receiver on loopback and tags its spans with the run id', () => {
    // ARRANGE
    const runId = 'a1b2c3d4';
    const loopback = /^http:\/\/127\.0\.0\.1:\d+$/;
    const expected = {
      OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
      OTEL_EXPORTER_OTLP_ENDPOINT: RECEIVER_ENDPOINT,
      OTEL_RESOURCE_ATTRIBUTES: 'eval.run_id=a1b2c3d4',
    };

    // ACT
    const environment = exportEnvironment(runId);

    // ASSERT
    expect(RECEIVER_ENDPOINT).toMatch(loopback);
    expect(environment).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('leaves the run tag out when the run has no id', () => {
    // ARRANGE
    const runId = undefined;

    // ACT
    const environment = exportEnvironment(runId);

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
    const environment = exportEnvironment(runId);

    // ASSERT
    expect(environment).not.toHaveProperty('OTEL_RESOURCE_ATTRIBUTES');
  });
});
