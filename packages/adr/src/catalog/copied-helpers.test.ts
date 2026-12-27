import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import { readCatalog } from './catalog.impure.ts';

const FUNCTION_RE = /^(?:async )?function (\w+)[\s\S]*?^}/gm;

function copiesByName(sources: readonly string[]): Map<string, Set<string>> {
  const copies = new Map<string, Set<string>>();
  for (const source of sources) {
    for (const [body, name] of source.matchAll(FUNCTION_RE)) {
      copies.set(name, (copies.get(name) ?? new Set()).add(body));
    }
  }
  return copies;
}

const divergedNames = (copies: ReadonlyMap<string, ReadonlySet<string>>): string[] =>
  [...copies].filter(([, bodies]) => bodies.size > 1).map(([name]) => name);

function shippedRulesSources(): string[] {
  const catalog = readCatalog(treeAssets(sourceTreeRoot()), { unreleased: true });
  const files = catalog.adrs.flatMap((adr) => adr.files).filter((file) => file.path.endsWith('.rules.ts'));
  return files.map((file) => file.text);
}

describe('success cases', () => {
  it('gives each helper that a rules file copies the same body in every copy', () => {
    // ARRANGE
    const copies = copiesByName(shippedRulesSources());
    // ACT
    const diverged = divergedNames(copies);
    // ASSERT
    expect(diverged).toEqual([]);
  });

  it('finds helpers copied across rules files, so the check above is not empty', () => {
    // ARRANGE
    const copies = shippedRulesSources().map((source) => [...copiesByName([source]).keys()]);
    // ACT
    const stringListCopies = copies.filter((names) => names.includes('stringList'));
    // ASSERT
    expect(stringListCopies.length).toBeGreaterThan(1);
  });
});

describe('failure cases', () => {
  it('names a helper whose copies differ', () => {
    // ARRANGE
    const sources = ['function pick(a) {\n  return a;\n}\n', 'function pick(a) {\n  return a + 1;\n}\n'];
    // ACT
    const diverged = divergedNames(copiesByName(sources));
    // ASSERT
    expect(diverged).toEqual(['pick']);
  });
});

describe('edge cases', () => {
  it('accepts identical copies and a name that only one file defines', () => {
    // ARRANGE
    const sources = [
      'function pick(a) {\n  return a;\n}\n',
      'function pick(a) {\n  return a;\n}\nfunction own() {\n}\n',
    ];
    // ACT
    const diverged = divergedNames(copiesByName(sources));
    // ASSERT
    expect(diverged).toEqual([]);
  });

  it('reads an async function as the same name as a plain one', () => {
    // ARRANGE
    const sources = ['async function pick(a) {\n  return a;\n}\n', 'function pick(a) {\n  return a;\n}\n'];
    // ACT
    const diverged = divergedNames(copiesByName(sources));
    // ASSERT
    expect(diverged).toEqual(['pick']);
  });
});
