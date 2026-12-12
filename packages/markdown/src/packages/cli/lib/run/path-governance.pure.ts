import type { LoadedConfig } from '../../../response-contract/lib/config-module.types.ts';
import { normalisePath } from '../../../foundation/lib/tree/path-shape.pure.ts';
import type { ModuleRequirements, QueryResult } from '../../../response-contract/index.ts';
import { intentsOf } from '../../../response-contract/index.ts';
import type { Invocation } from '../argv/argv.types.ts';
import type { DeclaredQueryView, DeclaredRequirements } from './declared-module.types.ts';
import { gatherAnswers } from './module-answers.pure.ts';
import type { ModuleAnswer, QueryAnswer } from './module-answers.types.ts';
import type { ConfigOutcome, QueryGathered } from './termination.types.ts';

export function pathGovernance<TRequirements>(
  path: string,
  answers: readonly ModuleAnswer<QueryAnswer<TRequirements>>[],
): QueryResult<TRequirements> {
  const modules: ModuleRequirements<TRequirements>[] = [];

  for (const answer of answers) {
    for (const claim of answer.answer) {
      modules.push({ module: answer.module, rule: claim.rule, requirements: claim.requirements });
    }
  }

  if (modules.length === 0) return { governance: 'invisible', path };

  return { governance: 'governed', path, modules };
}

export function queryGathered(
  invocation: Invocation,
  modules: readonly {
    readonly key: string;
    readonly query: (path: string, config: LoadedConfig) => QueryAnswer<DeclaredRequirements>;
  }[],
  cfg: ConfigOutcome<LoadedConfig>,
): QueryGathered {
  const { path, config, batch, intents } = invocation;
  const question = {
    kind: 'query' as const,
    modules: modules.map((module) => module.key),
    path,
    config,
    ...(intents ? { intents } : {}),
  };
  const paths = invocation.paths ?? [path];
  if (cfg.kind === 'rejected') {
    return batch ? { ...question, batch, paths, outcome: cfg } : { ...question, outcome: cfg };
  }
  const answer = (requestedPath: string): DeclaredQueryView => {
    const full = pathGovernance<DeclaredRequirements>(
      normalisePath(requestedPath),
      gatherAnswers(modules, (module) => module.query(requestedPath, cfg.result)),
    );
    return intents ? intentsOf(full) : full;
  };
  if (batch) return { ...question, batch, paths, outcome: { kind: 'answered', result: paths.map(answer) } };
  return { ...question, outcome: { kind: 'answered', result: answer(path) } };
}
