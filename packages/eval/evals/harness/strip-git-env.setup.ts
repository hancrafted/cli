import { withoutGitVariables } from './git-environment.ts';

const clean = withoutGitVariables(process.env);
for (const name of Object.keys(process.env)) {
  if (!(name in clean)) delete process.env[name];
}
