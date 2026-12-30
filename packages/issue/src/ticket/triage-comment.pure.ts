const MARKER = '<!-- hancrafted issue triage -->';

const HASH_LINE = /^<!-- ticketHash (\S+) -->\r?$/;

export const isTriageComment = (body: string): boolean => body.startsWith(MARKER);

export const markedComment = (text: string): string => `${MARKER}\n${text}`;

export const ticketHashLine = (ticketHash: string): string => `<!-- ticketHash ${ticketHash} -->`;

export const ticketHashIn = (body: string): string | undefined => HASH_LINE.exec(body.split('\n')[1] ?? '')?.[1];
