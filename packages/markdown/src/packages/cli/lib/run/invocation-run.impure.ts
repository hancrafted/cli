import { useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { readCheckPaths } from '../../../foundation/lib/tree/check-paths.impure.ts';
import { normalisePath } from '../../../foundation/lib/tree/path-shape.pure.ts';
import { listMarkdownFiles } from '../../../foundation/list-markdown-files.ts';
import { writeTargets } from '../../../foundation/write-targets.ts';
import type { FolderPlan } from '../../../indexes-harness/lib/plan/index-plan.types.ts';
import { indexesModule } from '../../../indexes-harness/module.ts';
import { linkedTargets, planFolders, planIndexes } from '../../../indexes-harness/plan-indexes.ts';
import type { CheckPath, ConfigFault } from '../../../response-contract/index.ts';
import { reaches, scopedCheck } from '../../../response-contract/index.ts';
import { CONFIG_MODULES, MODULE_SET } from '../../module-set.ts';
import type { Invocation, ReportingCommand } from '../argv/argv.types.ts';
import { auditVerdict } from './audit-report.pure.ts';
import type { MarkdownReading, MarkdownSettings } from './config-reading.types.ts';
import { checkVerdict } from './corpus-verdict.pure.ts';
import type { DeclaredViolation } from './declared-module.types.ts';
import { hostInstant } from './host-instant.impure.ts';
import { withIndexes } from './index-findings.pure.ts';
import { gatherAnswers, implementing, inScope, moduleCommands } from './module-answers.pure.ts';
import { pathAssessment } from './path-assessment.pure.ts';
import { queryGathered } from './path-governance.pure.ts';
import { resolvedInstant, route, terminationFor, withCorpusGuard } from './termination.pure.ts';
import type {
  AssessGathered,
  AuditGathered,
  CheckGathered,
  ConfigOutcome,
  Gathered,
  IndexGathered,
  QueryGathered,
} from './termination.types.ts';

interface Question extends Invocation {
  readonly reading: MarkdownReading;
}

type NoRoot = { readonly kind: 'no-root' };

const NO_INDEXES_SECTION: ConfigFault = {
  code: 'CONFIG_NO_MODULE_SECTION',
  location: `markdown.${indexesModule.configKey}`,
};

const ADD_SECTION = `add the section with at least one of ${CONFIG_MODULES.map(({ configKey }) => configKey).join(', ')}`;

function asked<TVerb extends ReportingCommand>(invocation: Invocation, verb: TVerb) {
  return implementing(inScope(MODULE_SET, invocation.modules), verb);
}

function keysOf(modules: readonly { readonly key: string }[]): string[] {
  return modules.map((module) => module.key);
}

function gatherConfig({ reading: { file, settings, faults } }: Question): ConfigOutcome<MarkdownSettings> {
  if (settings !== undefined) return { kind: 'answered', result: settings };
  const absent: ConfigFault = {
    code: 'CONFIG_NO_MODULE_SECTION',
    location: file,
  };
  if (faults.length > 0) return { kind: 'rejected', faults };
  return { kind: 'rejected', faults: [absent], lines: [`${file}:1: markdown is missing; ${ADD_SECTION}`] };
}

function gatherQuery(invocation: Question): QueryGathered {
  const querying = asked(invocation, 'query');
  const cfg = gatherConfig(invocation);
  return queryGathered(invocation, querying, cfg);
}

function gatherAudit(invocation: Question): AuditGathered {
  const { root, config } = invocation;
  const auditing = asked(invocation, 'audit');
  const outcome = withCorpusGuard(listMarkdownFiles(root), (files) => {
    const cfg = gatherConfig(invocation);
    if (cfg.kind === 'rejected') return cfg;
    const verdict = auditVerdict(gatherAnswers(auditing, (module) => module.audit(root, files, cfg.result)));
    if (verdict.kind === 'unreadable') return verdict;
    return { kind: 'answered' as const, result: verdict.result };
  });
  return { kind: 'audit', modules: keysOf(auditing), root, config, outcome };
}

function gatherAssess(invocation: Question): AssessGathered {
  const { path, config, now, root } = invocation;
  const instant = resolvedInstant(now, hostInstant());
  const assessing = asked(invocation, 'assess');
  const modules = keysOf(assessing);
  const cfg = gatherConfig(invocation);
  if (cfg.kind === 'rejected') return { kind: 'assess', modules, path, now: instant, config, outcome: cfg };

  const answers = assessing.map((module) => ({
    module: module.key,
    assessment: module.assess({ root, path }, instant, cfg.result),
  }));
  const result = pathAssessment(answers);
  return { kind: 'assess', modules, path, now: instant, config, outcome: { kind: 'answered', result } };
}

function wholeVerdict(invocation: Invocation, files: readonly string[], config: MarkdownSettings) {
  return checkVerdict<DeclaredViolation>(
    files.map(normalisePath),
    gatherAnswers(asked(invocation, 'check'), (module) => module.check(invocation.root, files, config)),
  );
}

function indexesInScope({ modules }: Invocation, scope: readonly CheckPath[] | undefined) {
  const runsEveryModule = keysOf(implementing(MODULE_SET, 'check')).every((key) => modules.includes(key));
  return ({ reads }: FolderPlan) =>
    runsEveryModule && (scope === undefined || reads.some((file) => scope.some((operand) => reaches(operand, file))));
}

function gatherCheck(invocation: Question): CheckGathered {
  const { root, config, paths } = invocation;
  const checking = asked(invocation, 'check');
  const outcome = withCorpusGuard(listMarkdownFiles(root), (files) => {
    const cfg = gatherConfig(invocation);
    if (cfg.kind === 'rejected') return cfg;
    const selection = readCheckPaths(root, paths ?? []);
    if (selection.kind === 'path-refused') return selection;

    const verdict = wholeVerdict(invocation, files, cfg.result);
    if (verdict.kind === 'unreadable') return verdict;
    const scope = paths?.map((_, index) => selection.paths[index]);
    const result = scopedCheck(verdict.result, verdict.governed, scope);
    const section = cfg.result.sectionFor(indexesModule);
    if (section === undefined) return { kind: 'answered' as const, result };

    const folders = planFolders(root, verdict.governed, section);
    return { kind: 'answered' as const, result: withIndexes(result, folders, indexesInScope(invocation, scope)) };
  });
  return { kind: 'check', modules: keysOf(checking), root, config, paths, outcome };
}

function withoutCorpus(invocation: Question): IndexGathered['outcome'] {
  const cfg = gatherConfig(invocation);
  const section = cfg.kind === 'rejected' ? undefined : cfg.result.sectionFor(indexesModule);
  const refused = section === undefined ? [] : linkedTargets(invocation.root, section);
  if (refused.length === 0) return { kind: 'no-root' };
  return { kind: 'answered', result: { written: [], unchanged: [], refused } };
}

function gatherIndex(invocation: Question): IndexGathered {
  const { root, config, modules } = invocation;
  const walked = withCorpusGuard(listMarkdownFiles(root), (files): Exclude<IndexGathered['outcome'], NoRoot> => {
    const cfg = gatherConfig(invocation);
    if (cfg.kind === 'rejected') return cfg;
    const section = cfg.result.sectionFor(indexesModule);
    if (section === undefined) return { kind: 'rejected', faults: [NO_INDEXES_SECTION] };
    const verdict = wholeVerdict(invocation, files, cfg.result);
    if (verdict.kind === 'unreadable') return verdict;

    const plan = planIndexes(root, verdict.governed, section);
    const unchanged = plan.files.filter((file) => file.before === file.after).map((file) => file.path);
    if (plan.refused.length > 0) {
      return { kind: 'answered', result: { written: [], unchanged, refused: plan.refused } };
    }
    const { written, refused } = writeTargets(
      root,
      plan.files.filter((file) => file.before !== file.after),
    );
    return { kind: 'answered', result: { written, unchanged, refused } };
  });
  const outcome = walked.kind === 'no-root' ? withoutCorpus(invocation) : walked;
  return { kind: 'index', modules, root, config, outcome };
}

function assertNever(value: never): never {
  throw new Error(`unreachable command: ${JSON.stringify(value)}`);
}

function gatherCommand(invocation: Question): Gathered {
  switch (invocation.command) {
    case 'help':
      return { kind: 'help' };
    case 'query':
      return gatherQuery(invocation);
    case 'audit':
      return gatherAudit(invocation);
    case 'assess':
      return gatherAssess(invocation);
    case 'check':
      return gatherCheck(invocation);
    case 'index':
      return gatherIndex(invocation);
    default:
      return assertNever(invocation.command);
  }
}

export function run(argv: readonly string[], base: string, reading: MarkdownReading) {
  useHostBase(base);
  const routed = route(argv, moduleCommands(MODULE_SET));
  if (routed.kind !== 'routed') return terminationFor(routed);

  return terminationFor(gatherCommand({ ...routed.invocation, reading }));
}
