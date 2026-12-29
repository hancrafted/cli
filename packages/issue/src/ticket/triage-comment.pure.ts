const MARKER = '<!-- hancrafted issue triage -->';

export const isTriageComment = (body: string): boolean => body.startsWith(MARKER);

export const markedComment = (text: string): string => `${MARKER}\n${text}`;
