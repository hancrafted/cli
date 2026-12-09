interface Context {
  readonly metadata?: {
    readonly files?: Readonly<Record<string, string>>;
    readonly toolCalls?: readonly { readonly name: string }[];
  };
}

const wroteFile = ({ metadata }: Context): boolean => metadata?.files?.['out/result.md']?.includes('fake cli') === true;
const calledWrite = ({ metadata }: Context): boolean =>
  metadata?.toolCalls?.some(({ name }) => name === 'Write') === true;

/** Passes when the run wrote out/result.md through a Write tool call. */
export default function grade(_output: string, context: Context) {
  const pass = wroteFile(context) && calledWrite(context);
  return { pass, score: pass ? 1 : 0, reason: pass ? 'wrote out/result.md' : 'out/result.md missing or no Write call' };
}
