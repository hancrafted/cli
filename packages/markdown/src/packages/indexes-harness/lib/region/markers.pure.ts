export const START_MARKER = '<!-- indexes:start -->';

export const END_MARKER = '<!-- indexes:end -->';

export function isMarker(text: string): boolean {
  return text === START_MARKER || text === END_MARKER;
}

export function holdsMarker(text: string): boolean {
  return text.includes(START_MARKER) || text.includes(END_MARKER);
}
