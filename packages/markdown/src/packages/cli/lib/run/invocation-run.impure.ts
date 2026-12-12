/**
 * Gather one invocation's ambient inputs and hand them to the composer.
 *
 * §184 split this file in two. What is left is the SHELL: it reads the runtime
 * version, walks the corpus, loads the config and reads the clock — the four
 * ambient inputs a command can need — and sequences them only where a real
 * dependency forces it (a config cannot be loaded through a root that could
 * not be walked; a governed file cannot be read before the corpus that names
 * it is known). It decides nothing about what those inputs MEAN: every exit
 * code, every envelope and the channel split all live in
 * `termination.pure.ts` now, behind the one call to `terminationFor` that ends
 * every branch below.
 */

import { readCheckPaths } from '../../../foundation/check-paths.ts';
import { listMarkdownFiles } from '../../../foundation/list-markdown-files.ts';
import { loadConfig } from '../../../foundation/load-config.ts';
import { nodeVersion } from '../../../foundation/node-version.ts';
import { normalisePath } from '../../../foundation/path-shape.ts';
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

/**
 * The Modules one invocation asks, narrowed to those carrying the verb.
 *
 * The parser already resolved the scope against the same declared set — the
 * named Module, or every implementer — so this narrows the descriptors to what
 * it resolved rather than deciding anything again. The config is still loaded
 * against the WHOLE set: it is one file and fails whole, so a fault under
 * another Module's key refuses a scoped run too.
 */
function asked<TVerb extends ReportingCommand>(invocation: Invocation, verb: TVerb) {
  return implementing(inScope(MODULE_SET, invocation.modules), verb);
}

/** The keys of the Modules asked, read off their own descriptors — the response's `modules`. */
function keysOf(modules: readonly { readonly key: string }[]): string[] {
  return modules.map((module) => module.key);
}

/**
 * Load the config once.
 *
 * Checks `load.config === undefined` in this single site; every reporting command
 * routes through here to acquire either valid config sections or rejection faults.
 */
function gatherConfig(config: string): ConfigOutcome<LoadedConfiguration> {
  const load = loadConfig(config, MODULE_SET);
  if (load.config === undefined) {
    return { kind: 'rejected', faults: load.faults };
  }
  return { kind: 'answered', result: load.config };
}

/**
 * What the config asks of one path, before anything exists there.
 *
 * Every declared Module that implements `query` is asked, and each answer is
 * named by the key on ITS OWN DESCRIPTOR rather than by a string written here.
 * A Module without the verb is skipped, never asked.
 */
function gatherQuery(invocation: Invocation): QueryGathered {
  const querying = asked(invocation, 'query');
  const cfg = gatherConfig(invocation.config);
  return queryGathered(invocation, querying, cfg);
}

/**
 * How every rule fared across the corpus.
 *
 * The corpus is enumerated BEFORE the config is read via `withCorpusGuard`.
 */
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

/**
 * What one file is worth believing, at one instant.
 *
 * The clock is read UNCONDITIONALLY here, whether or not `--now` was given:
 * `resolvedInstant` is the rule that decides which one counts, and it can only
 * be a plain pure ternary if both its inputs already exist by the time it
 * runs. Reading it lazily would put the rule back behind a conditional in this
 * file instead of in the composer.
 */
function gatherAssess(invocation: Invocation): AssessGathered {
  const { path, config, now, root } = invocation;
  const instant = resolvedInstant(now, hostInstant());
  const assessing = asked(invocation, 'assess');
  const modules = keysOf(assessing);
  const cfg = gatherConfig(config);
  if (cfg.kind === 'rejected') return { kind: 'assess', modules, path, now: instant, config, outcome: cfg };

  // `root` is always the default here: `--root` beside `assess` is refused as
  // conflicting input, so this is the current directory by construction.
  // `assess` keeps its own pair: the Conformance runner composes through
  // `pathAssessment` with this shape, so only the other three verbs ride
  // `gatherAnswers`. A Module without `assess` is skipped, exactly as one that
  // passes the path by is dropped there.
  const answers = assessing.map((module) => ({
    module: module.key,
    assessment: module.assess({ root, path }, instant, cfg.result),
  }));
  const result = pathAssessment(answers);
  return { kind: 'assess', modules, path, now: instant, config, outcome: { kind: 'answered', result } };
}

/**
 * Every governed file's violations, across one corpus.
 *
 * ORDERING CONTRACT: Enumerated BEFORE the config is read via `withCorpusGuard`.
 * A `--root` that cannot be walked is part of the invocation and must be answered
 * as a usage error — nothing at all on stdout. `withCorpusGuard` enforces that
 * `gatherConfig` is never evaluated when the corpus root is invalid.
 */
function gatherCheck(invocation: Invocation): CheckGathered {
  const { root, config, paths } = invocation;
  const checking = asked(invocation, 'check');
  const outcome = withCorpusGuard(listMarkdownFiles(root), (files) => {
    const cfg = gatherConfig(config);
    if (cfg.kind === 'rejected') return cfg;
    const selection = readCheckPaths(root, paths ?? []);
    if (selection.kind === 'path-refused') return selection;

    // Composed on the same terms as the steering command, and the counts with
    // it: `governedFiles` is a union over Modules, which no Module can see to
    // take.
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

/** Compile-time exhaustiveness: reached only if a switch left a case unhandled. */
function assertNever(value: never): never {
  throw new Error(`unreachable command: ${JSON.stringify(value)}`);
}

/**
 * THE VERB DISPATCH. Every command names its own gatherer, and nothing falls
 * through: `default` is reached only when `invocation.command` is narrowed to
 * `never`, so `Command` growing a sixth member with no case here is a
 * compile error — `assertNever` is passed a value that is no longer `never`
 * — rather than a routed-nowhere command at runtime.
 */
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

/**
 * Run one invocation.
 *
 * The runtime is checked BEFORE the argv — `route` is the assertable half of
 * that contract; this is the sequencing half. `--help` sits behind the
 * runtime floor too, which is a choice rather than an oversight: many tools
 * answer help on any runtime, but a caller on an unsupported Node is one
 * command away from a report they must not trust, and the refusal names the
 * supported range while the help text does not. `route` places `--help`
 * behind the floor along with every reporting command, which keeps the
 * ordering above a single rule instead of one with an exception.
 *
 * @param argv The arguments after the executable and script.
 */
export function run(argv: readonly string[]) {
  const routed = route(nodeVersion(), argv, moduleCommands(MODULE_SET));
  if (routed.kind !== 'routed') return terminationFor(routed);

  return terminationFor(gatherCommand(routed.invocation));
}
