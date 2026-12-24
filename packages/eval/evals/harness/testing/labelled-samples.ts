import path from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { hostPorts } from './host-ports.ts';

export interface LabelledSample {
  readonly name: string;
  readonly label: { readonly status: string; readonly verdict: string; readonly why: string };
  readonly did: string;
  readonly output: string;
  readonly metadata: {
    readonly files: Readonly<Record<string, string>>;
    readonly removedFiles: readonly string[];
  };
}

const { fs } = hostPorts({});

function sampleIn(examples: string, name: string): LabelledSample {
  const file = path.join(examples, name) as AbsolutePath;
  const read = fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read the sample ${file}`);
  return { name, ...JSON.parse(read.text) } as LabelledSample;
}

export function labelledSamples(graderFolder: string): LabelledSample[] {
  const examples = path.join(graderFolder, 'examples');
  return (fs.list(examples as AbsolutePath) ?? [])
    .map((entry) => entry.name)
    .sort()
    .map((name) => sampleIn(examples, name));
}
