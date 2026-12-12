import { useHostBase } from '../../../foundation/lib/platform/node-host.impure.ts';
import { readCheckPaths } from '../../../foundation/lib/tree/check-paths.impure.ts';
import { listMarkdownFiles } from '../../../foundation/list-markdown-files.ts';
import { loadConfig } from '../../../foundation/load-config.ts';
import { normalisePath } from '../../../foundation/lib/tree/path-shape.pure.ts';
import { scopedCheck } from '../../../response-contract/index.ts';
import { MODULE_SET } from '../../module-set.ts';
import type { Invocation, ReportingCommand } from '../argv/argv.types.ts';
import { auditVerdict } from './audit-report.pure.ts';
import { checkVerdict } from './corpus-verdict.pure.ts';
import type { DeclaredViolation } from './declared-module.types.ts';
import { hostInstant } from './host-instant.impure.ts';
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
  QueryGathered,
} from './termination.types.ts';

type LoadedConfiguration = NonNullable<ReturnType<typeof loadConfig>['config']>;

function asked<TVerb extends ReportingCommand>(invocation: Invocation, verb: TVerb) {
  return implementing(inScope(MODULE_SET, invocation.modules), verb);
}

function keysOf(modules: readonly { readonly key: string }[]): string[] {
  return modules.map((module) => module.key);
}

function gatherConfig(config: string): ConfigOutcome<LoadedConfiguration> {
  const load = loadConfig(config, MODULE_SET);
  if (load.config === undefined) {
    return { kind: 'rejected', faults: load.faults };
  }
  return { kind: 'answered', result: load.config };
}

function gatherQuery(invocation: Invocation): QueryGathered {
  const querying = asked(invocation, 'query');
  const cfg = gatherConfig(invocation.config);
  return queryGathered(invocation, querying, cfg);
}

function gatherAudit(invocation: Invocation): AuditGathered {
  const { root, config } = invocation;
  const auditing = asked(invocation, 'audit');
  const outcome = withCorpusGuard(listMarkdownFiles(root), (files) => {
    const cfg = gatherConfig(config);
    if (cfg.kind === 'rejected') return cfg;
    const verdict = auditVerdict(gatherAnswers(auditing, (module) => module.audit(root, files, cfg.result)));
    if (verdict.kind === 'unreadable') return verdict;
    return { kind: 'answered' as const, result: verdict.result };
  });
  return { kind: 'audit', modules: keysOf(auditing), root, config, outcome };
}

function gatherAssess(invocation: Invocation): AssessGathered {
  const { path, config, now, root } = invocation;
  const instant = resolvedInstant(now, hostInstant());
  const assessing = asked(invocation, 'assess');
  const modules = keysOf(assessing);
  const cfg = gatherConfig(config);
  if (cfg.kind === 'rejected') return { kind: 'assess', modules, path, now: instant, config, outcome: cfg };

  const answers = assessing.map((module) => ({
    module: module.key,
    assessment: module.assess({ root, path }, instant, cfg.result),
  }));
  const result = pathAssessment(answers);
  return { kind: 'assess', modules, path, now: instant, config, outcome: { kind: 'answered', result } };
}

function gatherCheck(invocation: Invocation): CheckGathered {
  const { root, config, paths } = invocation;
  const checking = asked(invocation, 'check');
  const outcome = withCorpusGuard(listMarkdownFiles(root), (files) => {
    const cfg = gatherConfig(config);
    if (cfg.kind === 'rejected') return cfg;
    const selection = readCheckPaths(root, paths ?? []);
    if (selection.kind === 'path-refused') return selection;

    const verdict = checkVerdict<DeclaredViolation>(
      files.map(normalisePath),
      gatherAnswers(checking, (module) => module.check(root, files, cfg.result)),
    );
    if (verdict.kind === 'unreadable') return verdict;
    const result = scopedCheck(
      verdict.result,
      verdict.governed,
      paths?.map((_, index) => selection.paths[index]),
    );
    return { kind: 'answered' as const, result };
  });
  return { kind: 'check', modules: keysOf(checking), root, config, paths, outcome };
}

function assertNever(value: never): never {
  throw new Error(`unreachable command: ${JSON.stringify(value)}`);
}

function gatherCommand(invocation: Invocation): Gathered {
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
    default:
      return assertNever(invocation.command);
  }
}

export function run(argv: readonly string[], base: string) {
  useHostBase(base);
  const routed = route(argv, moduleCommands(MODULE_SET));
  if (routed.kind !== 'routed') return terminationFor(routed);

  return terminationFor(gatherCommand(routed.invocation));
}
