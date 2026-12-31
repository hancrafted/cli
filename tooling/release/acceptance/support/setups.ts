import { copyFileSync, linkSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPOSITORY } from '../../../acceptance/hancrafted.ts';
import { addTools, withTools } from '../../../acceptance/repository.ts';

const ELF = [0x7f, 0x45, 0x4c, 0x46];
const MACH_O = [0xcf, 0xfa, 0xed, 0xfe];
const X86_64 = 0x3e;
const ARM_64 = 0xb7;
const WORKFLOW = readFileSync(join(REPOSITORY, '.github/workflows/release.yml'), 'utf8');

interface Binary {
  readonly magic: readonly number[];
  readonly machine: number;
  readonly bits?: number;
}

const withBinary = ({ magic, machine, bits = 64 }: Binary) =>
  withTools((project) => {
    const header = new Uint8Array(64);
    header.set(magic);
    header[4] = bits / 32;
    header[18] = machine;
    mkdirSync(join(project, 'dist'));
    writeFileSync(join(project, 'dist/hancrafted-linux-x64'), header);
  });

function addInstaller(project: string): void {
  const [installer] = /[\w./-]+\/install\.sh/.exec(WORKFLOW) ?? [];
  if (installer === undefined) throw new Error('release.yml publishes no install.sh');
  copyFileSync(join(REPOSITORY, installer), join(project, 'install.sh'));
}

const setups = {
  'the tools of this repository': addTools,
  'install.sh is the installer that the release publishes': addInstaller,
  'install.sh is the installer, and a running program holds the old binary': (project: string): void => {
    addInstaller(project);
    linkSync(join(project, 'home/.local/bin/hancrafted'), join(project, 'running'));
  },
  'the build left a binary for Linux on x64': withBinary({ magic: ELF, machine: X86_64 }),
  'the build left a binary for macOS': withBinary({ magic: MACH_O, machine: X86_64 }),
  'the build left a binary for Linux on arm64': withBinary({ magic: ELF, machine: ARM_64 }),
  'the build left a binary for Linux with 32 bits': withBinary({ magic: ELF, machine: X86_64, bits: 32 }),
};

export const support = { setups };
