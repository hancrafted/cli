import type { Action, Integration } from '../plan/plan.types.ts';
import { TEMPLATE_FILES } from './eval-template.pure.ts';

export const PROMPTFOO_VERSION = '0.128.0';

const GRADER_KIT_FOLDER = 'evals/harness';

const EVAL_GITIGNORE_LINES = ['evals/.promptfoo/', 'evals/skills/*/results/'];

const PINNED_NOTICE = `promptfoo is pinned to ~${PROMPTFOO_VERSION}, the version \`hancrafted eval\` is built against; a newer one runs with a warning. npm warns that its esbuild and fsevents install scripts are not covered by allowScripts. They run in your dev tree only.`;

const KIT_README = `# Grader kit

\`hancrafted init\` and \`hancrafted update\` own the files in this folder and replace them. Import \`Grader\`, \`verdict\` and \`notGraded\` from \`graders/\` in your graders; put helpers of your own next to the suite, in \`evals/skills/<skill>/graders/lib/\`.

- \`graders/grader.types.ts\`: \`Grader\`, the type of a grader.
- \`graders/verdict.pure.ts\`: \`verdict(pass, reason)\` and \`notGraded(reason)\`, the only way to build a verdict.
- \`metadata.pure.ts\`, \`tool-call.types.ts\`: \`GraderContext\`, what a grader reads from \`context.metadata\`.
- \`guards.pure.ts\`: \`isRecord\`.
- \`graders/lib/reply-and-files.pure.ts\`: an assertion \`transform\` that shows an \`llm-rubric\` judge the reply and the changed files.
- \`graders/code/ends-with-line-containing/grade.ts\`: a grader the refine suite shares.
- \`human-rating.md\`: how to rate a human grader in promptfoo's viewer.

promptfoo is pinned to ~${PROMPTFOO_VERSION}. npm warns that its esbuild and fsevents install scripts are not covered by allowScripts.
`;

export const evalSuites: Integration = {
  id: 'eval',
  label: 'eval — promptfoo skill evals, the grader kit and an example suite',

  plan(input) {
    const kit = Object.entries(input.bundle.graderKit).map(([path, contents]): Action => ({
      kind: 'writeFile',
      path: `${GRADER_KIT_FOLDER}/${path}`,
      contents,
      overwrite: true,
    }));
    const template = Object.entries(TEMPLATE_FILES).map(([path, contents]): Action => ({
      kind: 'writeFile',
      path,
      contents,
      overwrite: false,
    }));
    return [
      { kind: 'installDeps', dev: [`promptfoo@${PROMPTFOO_VERSION}`] },
      { kind: 'mergePackageJson', patch: { scripts: { eval: 'hancrafted eval' } } },
      { kind: 'appendLines', path: '.gitignore', lines: EVAL_GITIGNORE_LINES },
      ...kit,
      { kind: 'writeFile', path: `${GRADER_KIT_FOLDER}/README.md`, contents: KIT_README, overwrite: true },
      ...template,
      { kind: 'notice', message: PINNED_NOTICE },
    ];
  },
};
