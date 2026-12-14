import type { Integration } from './plan.types.ts';
import { agentDocs } from '../integrations/agent-docs.pure.ts';
import { archgate } from '../integrations/archgate.pure.ts';
import { claudeSettings } from '../integrations/claude-settings.pure.ts';
import { evalSuites } from '../integrations/eval.pure.ts';
import { dependabot } from '../integrations/dependabot.pure.ts';
import { evalManual } from '../integrations/eval-manual.pure.ts';
import { fallow } from '../integrations/fallow.pure.ts';
import { githubCi } from '../integrations/github-ci.pure.ts';
import { husky } from '../integrations/husky.pure.ts';
import { knip } from '../integrations/knip.pure.ts';
import { markdownHarness } from '../integrations/markdown-harness.pure.ts';
import { mutation } from '../integrations/mutation.pure.ts';
import { nightly } from '../integrations/nightly.pure.ts';
import { oxfmt } from '../integrations/oxfmt.pure.ts';
import { oxlint } from '../integrations/oxlint.pure.ts';
import { skills } from '../integrations/skills.pure.ts';
import { trivy } from '../integrations/trivy.pure.ts';
import { verify } from '../integrations/verify.pure.ts';
import { vitest } from '../integrations/vitest.pure.ts';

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
  nightly,
  trivy,
  dependabot,
  evalSuites,
  evalManual,
];
