const LONGEST_MESSAGE_BYTES = 900_000;

function problemOf(message: string): string | undefined {
  if (message.startsWith('-')) {
    return 'the message starts with "-", and an agent CLI can take that for an option';
  }
  const size = new TextEncoder().encode(message).length;
  return size > LONGEST_MESSAGE_BYTES
    ? `the message has ${size} bytes, and an agent CLI takes at most ${LONGEST_MESSAGE_BYTES}`
    : undefined;
}

export function refuseUnsafeArgument(message: string): void {
  const problem = problemOf(message);
  if (problem !== undefined) throw new Error(problem);
}
