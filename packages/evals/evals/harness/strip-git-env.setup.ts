import { isGitVariable } from './git-environment.ts';

for (const name of Object.keys(process.env)) {
  if (isGitVariable(name)) delete process.env[name];
}
