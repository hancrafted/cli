import type { TranscriptEvent } from './transcript.pure.ts';

const pad = (n: number): string => String(n).padStart(2, '0');

export function localTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function renderEvents(label: string, events: readonly TranscriptEvent[]): string[] {
  return [...events]
    .sort((a, b) => a.t.localeCompare(b.t))
    .map((event) => `${localTime(event.t)}  ${label}  ${event.kind.padEnd(9)} ${event.text.replace(/\n/g, ' ')}`);
}
