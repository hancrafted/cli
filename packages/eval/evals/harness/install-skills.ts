import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { under } from './absolute.pure.ts';
import { gitEnvironment } from './launcher.ts';
import type { SkillInstall } from './skill-install.types.ts';

type InstallPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface InstallRequest {
  readonly repo: AbsolutePath;
  readonly ref: string;
  readonly install: SkillInstall;
  readonly skillDir: string;
}

export interface Installed {
  readonly hidden: readonly string[];
  readonly reserved: readonly string[];
}

export async function execute(ports: InstallPorts, cwd: AbsolutePath, commandLine: readonly string[]): Promise<void> {
  const [command = '', ...args] = commandLine;
  const result = await ports.proc.run({
    command,
    args,
    cwd,
    environment: gitEnvironment(ports.machine),
    output: 'capture',
  });
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `${command} ${args.join(' ')} exited with ${result.code}`);
  }
}

interface SingleRequest extends InstallRequest {
  readonly skill: string;
}

async function archiveSkill(ports: InstallPorts, request: SingleRequest, tarball: AbsolutePath): Promise<void> {
  try {
    const target = ['archive', '--format=tar', `--output=${tarball}`, request.ref, `skills/${request.skill}`];
    await execute(ports, request.repo, ['git', ...target]);
  } catch (error) {
    throw new Error(
      `cannot install ${request.skill} at ${request.ref}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

async function installSkill(ports: InstallPorts, request: SingleRequest, root: AbsolutePath): Promise<Installed> {
  const stage = under(root, '.eval', 'stage');
  ports.fs.makeDirectory(stage, false);
  const tarball = under(root, '.eval', 'skill.tar');
  await archiveSkill(ports, request, tarball);
  await execute(ports, root, ['tar', '-xf', tarball, '-C', stage]);
  const target = under(root, request.skillDir, request.skill);
  ports.fs.makeDirectory(under(root, request.skillDir), false);
  if (ports.fs.rename(under(stage, 'skills', request.skill), target) !== 'renamed') {
    throw new Error(`cannot install ${request.skill} at ${request.ref}: the archive holds no skills/${request.skill}`);
  }
  const folder = `${request.skillDir}/${request.skill}`;
  return { hidden: [folder], reserved: [folder] };
}

export const installSkills = (ports: InstallPorts, request: InstallRequest, root: AbsolutePath): Promise<Installed> =>
  installSkill(ports, { ...request, skill: request.install.skill }, root);
