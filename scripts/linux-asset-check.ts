import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ELF_MAGIC = [0x7f, 0x45, 0x4c, 0x46];
const ELF_CLASS_64 = 2;
const MACHINE_OFFSET = 18;
const MACHINE_X86_64 = 0x3e;

export function elfProblems(bytes: Uint8Array): string[] {
  if (!ELF_MAGIC.every((byte, index) => bytes[index] === byte)) return ['it is not an ELF file'];
  const problems: string[] = [];
  if (bytes[4] !== ELF_CLASS_64) problems.push('it is not a 64-bit ELF file');
  const machine = (bytes[MACHINE_OFFSET] ?? 0) | ((bytes[MACHINE_OFFSET + 1] ?? 0) << 8);
  if (machine !== MACHINE_X86_64) problems.push(`its machine is 0x${machine.toString(16)}, not x86-64`);
  return problems;
}

function main(): void {
  const asset = resolve(process.argv[2] ?? 'dist/hancrafted-linux-x64');
  const problems = elfProblems(readFileSync(asset));
  for (const problem of problems) console.error(`linux asset: ${asset}: ${problem}`);
  if (problems.length === 0) console.log(`linux asset: ${asset} is a 64-bit x86-64 ELF file`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

if (import.meta.main) main();
