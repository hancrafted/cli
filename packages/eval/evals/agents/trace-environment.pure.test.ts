import { describe, expect, it } from 'vitest';
import { claudeTraceEnvironment, copilotTraceEnvironment } from './trace-environment.pure.ts';

const phoenixUrl = 'http://127.0.0.1:6006';

describe('trace environments for native OpenTelemetry export', () => {
  describe('success cases', () => {
    it('turns on Claude Code beta traces to Phoenix over OTLP protobuf, with no metrics or logs', () => {
      // ARRANGE
      const expected = {
        CLAUDE_CODE_ENABLE_TELEMETRY: '1',
        CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
        OTEL_TRACES_EXPORTER: 'otlp',
        OTEL_METRICS_EXPORTER: 'none',
        OTEL_LOGS_EXPORTER: 'none',
        OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
        OTEL_EXPORTER_OTLP_ENDPOINT: phoenixUrl,
        OTEL_RESOURCE_ATTRIBUTES: 'openinference.project.name=claude-code,eval.cli=claude,eval.run_id=run-42',
      };

      // ACT
      const environment = claudeTraceEnvironment({ phoenixUrl, runId: 'run-42' });

      // ASSERT
      expect(environment).toMatchObject(expected);
    });

    it('turns on Copilot CLI traces with prompt and reply content on the spans', () => {
      // ARRANGE
      const expected = {
        COPILOT_OTEL_ENABLED: '1',
        COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
        OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
        OTEL_EXPORTER_OTLP_ENDPOINT: phoenixUrl,
        OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: 'SPAN_ONLY',
        OTEL_RESOURCE_ATTRIBUTES: 'openinference.project.name=copilot,eval.cli=copilot,eval.run_id=run-42',
      };

      // ACT
      const environment = copilotTraceEnvironment({ phoenixUrl, runId: 'run-42' });

      // ASSERT
      expect(environment).toMatchObject(expected);
    });
  });

  describe('failure cases', () => {
    it('never turns on raw API body logging, which would copy full requests into telemetry', () => {
      // ARRANGE
      const rawBodyLogging = 'OTEL_LOG_RAW_API_BODIES';

      // ACT
      const environment = claudeTraceEnvironment({ phoenixUrl, runId: 'run-42' });

      // ASSERT
      expect(environment).not.toHaveProperty(rawBodyLogging);
    });
  });

  describe('edge cases', () => {
    it('percent-encodes a run id that holds the resource attribute separators', () => {
      // ARRANGE
      const expected = 'openinference.project.name=claude-code,eval.cli=claude,eval.run_id=a%2Cb%3Dc';

      // ACT
      const environment = claudeTraceEnvironment({ phoenixUrl, runId: 'a,b=c' });

      // ASSERT
      expect(environment.OTEL_RESOURCE_ATTRIBUTES).toBe(expected);
    });
  });
});
