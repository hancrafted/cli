/** Passes when the reply echoes the first line of the fixture's NOTE.md. */
export default function grade(output: string) {
  const pass = output.includes('note=a saved note');
  return {
    pass,
    score: pass ? 1 : 0,
    reason: pass ? 'echoed the fixture note' : 'the fixture note is not in the reply',
  };
}
