import { describe, expect, it } from 'vitest';

import { capturingKeys, captureNote, captureWarning } from './copilot-capture.pure.ts';

describe('success cases', () => {
  it('lists every capture key a nested settings file turns on', () => {
    // ARRANGE
    const settings = JSON.stringify({
      telemetry: {
        captureContent: true,
        capture: { prompts: true, responses: false, toolArguments: true, toolOutput: true, policyDetail: true },
      },
    });

    // ACT
    const keys = capturingKeys(settings);

    // ASSERT
    expect(keys).toEqual([
      'telemetry.captureContent',
      'telemetry.capture.prompts',
      'telemetry.capture.toolArguments',
      'telemetry.capture.toolOutput',
      'telemetry.capture.policyDetail',
    ]);
  });

  it('reads a dotted key written flat', () => {
    // ARRANGE
    const settings = JSON.stringify({ 'telemetry.capture.responses': true });

    // ACT
    const keys = capturingKeys(settings);

    // ASSERT
    expect(keys).toEqual(['telemetry.capture.responses']);
  });

  it('names the keys, the file, the override and the flag in the warning, and names the keys in the report note', () => {
    // ARRANGE
    const keys = ['telemetry.captureContent'];

    // ACT
    const warning = captureWarning('/home/u/.copilot/settings.json', keys);
    const note = captureNote(keys);

    // ASSERT
    expect(warning).toContain('/home/u/.copilot/settings.json');
    expect(warning).toContain('telemetry.captureContent');
    expect(warning).toContain('override');
    expect(warning).toContain('--trace-content');
    expect(note).toContain('telemetry.captureContent');
    expect(note).toContain('prompt, response and tool content');
  });
});

describe('failure cases', () => {
  it('returns undefined for text that is not a JSON object, so the run can say it could not check', () => {
    // ARRANGE
    const settings = '{ "telemetry": ';

    // ACT
    const keys = capturingKeys(settings);

    // ASSERT
    expect(keys).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('lists nothing for settings with capture absent, false or not a boolean', () => {
    // ARRANGE
    const settings = JSON.stringify({
      theme: 'default',
      telemetry: { captureContent: 'true', capture: { prompts: false } },
    });

    // ACT
    const keys = capturingKeys(settings);

    // ASSERT
    expect(keys).toEqual([]);
  });
});
