export default (output: string, { metadata }: { metadata: object }) => ({ pass: true, score: 1, reason: JSON.stringify(metadata, null, 2) });
