/// <reference path="../rules.d.ts" />

// decision: ARCH-014 §1
const ENTRY = 'node packages/cli/src/main.ts verify';
const HOOKS: Readonly<Record<string, string>> = {
  '.husky/pre-commit': `${ENTRY} commit --from-hook`,
  '.husky/pre-push': `${ENTRY} push --from-hook`,
};
const GATE = `${ENTRY} all`;
const CI = '.github/workflows/ci.yml';
const CI_PLANS = ['static', 'unit', 'slow', 'build', 'acceptance'];
const SHARE = 'CI_SHARD: ${{ strategy.job-index }}/${{ strategy.job-total }}';
const CONFIG = 'hancrafted.config.yaml';

const RELEASE_DOWNLOAD_RE = /releases\/(?:latest\/)?download|gh release download/;
const RUN_RE = /^\s*(?:- )?run:\s*(.+?)\s*$/;
const BLOCK_SCALAR_RE = /^[|>]/;
const INSTALL_RE = /^npm ci(?: --[\w=.-]+)*$/;

const SELF_GATE = '(ARCH-014 [self-gate])';
const ONE_WAY_IN = '(ARCH-014 [checks-enter-a-plan])';

interface Run {
  command: string;
  line: number;
}

const textOf = (ctx: RuleContext, path: string): Promise<string> => ctx.readFile(path).catch(() => '');

function hookCommands(source: string): string[] {
  return source
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

function runsOf(workflow: string): Run[] {
  return workflow.split('\n').flatMap((text, index) => {
    const value = RUN_RE.exec(text)?.[1];
    if (value === undefined || BLOCK_SCALAR_RE.test(value)) return [];
    return [{ command: value.replace(/^(['"])(.*)\1$/, '$2'), line: index + 1 }];
  });
}

async function binaryCommand(ctx: RuleContext): Promise<string | undefined> {
  const config = await ctx.readYAML(CONFIG).then(
    ({ content }) => content as { init?: { ciBinary?: { command?: string } } } | null,
    () => undefined,
  );
  return config?.init?.ciBinary?.command;
}

async function checkHooks(ctx: RuleContext): Promise<void> {
  for (const [file, expected] of Object.entries(HOOKS)) {
    const commands = hookCommands(await textOf(ctx, file));
    if (commands.length === 1 && commands[0] === expected) continue;
    ctx.report.violation({ message: `'${file}' must run '${expected}' and nothing else ${SELF_GATE}.`, file });
  }
}

async function checkGateScript(ctx: RuleContext): Promise<void> {
  const { scripts } = (await ctx.readJSON('package.json').catch(() => ({}))) as { scripts?: Record<string, string> };
  if (scripts?.gate === GATE) return;
  ctx.report.violation({ message: `The script 'gate' must be '${GATE}' ${SELF_GATE}.`, file: 'package.json' });
}

async function checkCi(ctx: RuleContext): Promise<void> {
  const workflow = await textOf(ctx, CI);
  const commands = runsOf(workflow).map(({ command }) => command);
  const binary = await binaryCommand(ctx);
  const required = [...CI_PLANS.map((plan) => `hancrafted verify ${plan}`), ...(binary === undefined ? [] : [binary])];
  if (binary === undefined)
    ctx.report.violation({
      message: `'${CONFIG}' has no init.ciBinary, so CI would download a release ${SELF_GATE}.`,
      file: CONFIG,
    });
  for (const command of required.filter((needed) => !commands.includes(needed)))
    ctx.report.violation({ message: `CI never runs '${command}' ${SELF_GATE}.`, file: CI });
  const shares = workflow.split('\n').filter((line) => line.includes('CI_SHARD:'));
  if (shares.some((line) => line.trim() !== SHARE))
    ctx.report.violation({ message: `Each share of a plan must be '${SHARE}' ${SELF_GATE}.`, file: CI });
  if (RELEASE_DOWNLOAD_RE.test(workflow))
    ctx.report.violation({
      message: `CI downloads a release; build the binary from the commit ${SELF_GATE}.`,
      file: CI,
    });
}

export default {
  rules: {
    'self-gate': {
      description:
        'Both git hooks and the gate script start hancrafted from packages/cli/src/main.ts, and ci.yml runs static, unit, slow, build and acceptance with a binary built from the commit.',
      severity: 'error',
      async check(ctx) {
        await checkHooks(ctx);
        await checkGateScript(ctx);
        await checkCi(ctx);
      },
    },
    'checks-enter-a-plan': {
      description: 'A one-line run: of ci.yml installs dependencies, builds the binary or runs a plan of verify.',
      severity: 'error',
      async check(ctx) {
        const allowed = new Set([await binaryCommand(ctx), ...CI_PLANS.map((plan) => `hancrafted verify ${plan}`)]);
        for (const { command, line } of runsOf(await textOf(ctx, CI))) {
          if (allowed.has(command) || INSTALL_RE.test(command)) continue;
          ctx.report.violation({
            message: `CI runs '${command}' as a step of its own. Add the check to verify.steps in hancrafted.config.yaml ${ONE_WAY_IN}.`,
            file: CI,
            line,
          });
        }
      },
    },
  },
} satisfies RuleSet;
