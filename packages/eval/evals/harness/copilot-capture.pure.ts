import { isRecord } from './guards.pure.ts';

const CAPTURE_KEYS = [
  'telemetry.captureContent',
  'telemetry.capture.prompts',
  'telemetry.capture.responses',
  'telemetry.capture.toolArguments',
  'telemetry.capture.toolOutput',
  'telemetry.capture.policyDetail',
] as const;

function valueAt(settings: Record<string, unknown>, key: string): unknown {
  if (key in settings) return settings[key];
  return key.split('.').reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), settings);
}

export function capturingKeys(settingsText: string): string[] | undefined {
  let settings: unknown;
  try {
    settings = JSON.parse(settingsText);
  } catch {
    return undefined;
  }
  if (!isRecord(settings)) return undefined;
  return CAPTURE_KEYS.filter((key) => valueAt(settings, key) === true);
}

export function captureWarning(file: string, keys: readonly string[]): string {
  return `warning: ${file} sets ${keys.join(', ')}, which override the harness's NO_CONTENT\nCopilot spans in this run will contain prompt, response or tool content; pass --trace-content to accept that, or turn the keys off\n`;
}

export function unreadableSettingsWarning(file: string): string {
  return `warning: cannot read ${file} as JSON; whether Copilot settings capture trace content is unchecked for this run\n`;
}

export function captureNote(keys: readonly string[]): string {
  return `Copilot settings (${keys.join(', ')}) override the harness: traces for this run may contain prompt, response and tool content.`;
}
