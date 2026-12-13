import type { Integration } from '../plan/plan.types.ts';
import { agentDocs } from './agent-docs.pure.ts';
import { archgate } from './archgate.pure.ts';
import { claudeSettings } from './claude-settings.pure.ts';
import { fallow } from './fallow.pure.ts';
import { githubCi } from './github-ci.pure.ts';
import { husky } from './husky.pure.ts';
import { knip } from './knip.pure.ts';
import { markdownHarness } from './markdown-harness.pure.ts';
import { mutation } from './mutation.pure.ts';
import { oxfmt } from './oxfmt.pure.ts';
import { oxlint } from './oxlint.pure.ts';
import { skills } from './skills.pure.ts';
import { trivy } from './trivy.pure.ts';
import { verify } from './verify.pure.ts';
import { vitest } from './vitest.pure.ts';

export const registry: Integration[] = [
  archgate,
  oxlint,
  oxfmt,
  vitest,
  knip,
  fallow,
  mutation,
  markdownHarness,
  agentDocs,
  verify,
  claudeSettings,
  husky,
  skills,
  githubCi,
  trivy,
];
