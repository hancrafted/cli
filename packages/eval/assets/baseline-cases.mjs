import { run } from './exchange.mjs';

export function beforeAll(context) {
  const tests = context.suite.tests?.map((test) =>
    test.metadata?.baseline === 'skip' ? { ...test, providers: run.withPrinciple } : test,
  );
  return { suite: { ...context.suite, tests } };
}
