import { describe, expect, it } from 'vitest';

import type { ModuleClaim } from '../../../response-contract/index.ts';
import { pathGovernance } from './path-governance.pure';

const ASKS_FOR_TYPE: ModuleClaim = {
  rule: { ruleId: 'the-rule', intent: 'Everything under docs/ says what it is' },
  requirements: { fields: [{ field: 'type', presence: 'required' }] },
};

const ASKS_FOR_TITLE: ModuleClaim = {
  rule: { ruleId: 'other-rule', intent: 'Everything under docs/ names itself' },
  requirements: { fields: [{ field: 'title', presence: 'required' }] },
};

describe('success cases', () => {
  describe('pathGovernance', () => {
    it('mirrors the check shape: one requirements block per governing Module, in declared order', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = {
        governance: 'governed',
        path: 'docs/a.md',
        modules: [
          { module: 'zulu', ...ASKS_FOR_TYPE },
          { module: 'alpha', ...ASKS_FOR_TITLE },
        ],
      };
      // ACT
      const actual = pathGovernance(path, [
        { module: 'zulu', answer: [ASKS_FOR_TYPE] },
        { module: 'alpha', answer: [ASKS_FOR_TITLE] },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('lists every governing Module, including one with nothing to complain about', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = ['zulu', 'alpha'];
      // ACT
      const answered = pathGovernance(path, [
        { module: 'zulu', answer: [ASKS_FOR_TYPE] },
        { module: 'alpha', answer: [ASKS_FOR_TITLE] },
      ]);
      const actual = answered.governance === 'governed' ? answered.modules.map((block) => block.module) : undefined;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    // spec: packages/markdown/docs/decision-records/0011-claim-is-what-a-module-asks-of-a-path.md#claim-is-what-one-candidate-rule-asks-of-one-path
    it('names one block per candidate when a Module answers with several claims, in the order it gave them', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = {
        governance: 'governed',
        path: 'docs/a.md',
        modules: [
          { module: 'zulu', ...ASKS_FOR_TYPE },
          { module: 'alpha', ...ASKS_FOR_TITLE },
          { module: 'alpha', ...ASKS_FOR_TYPE },
        ],
      };
      // ACT
      const actual = pathGovernance(path, [
        { module: 'zulu', answer: [ASKS_FOR_TYPE] },
        { module: 'alpha', answer: [ASKS_FOR_TITLE, ASKS_FOR_TYPE] },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('pathGovernance', () => {
    it('answers invisible when the only Module asked hands back no candidate at all', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = { governance: 'invisible', path: 'docs/a.md' };
      // ACT
      const actual = pathGovernance(path, [{ module: 'alpha', answer: [] }]);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers invisible when no Module claims the path', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = { governance: 'invisible', path: 'docs/a.md' };
      // ACT
      const actual = pathGovernance(path, [
        { module: 'zulu', answer: [] },
        { module: 'alpha', answer: [] },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('pathGovernance', () => {
    it('answers governed when one Module claims the path and another passes by', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = { governance: 'governed', path: 'docs/a.md', modules: [{ module: 'alpha', ...ASKS_FOR_TITLE }] };
      // ACT
      const actual = pathGovernance(path, [
        { module: 'zulu', answer: [] },
        { module: 'alpha', answer: [ASKS_FOR_TITLE] },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers invisible for a path no Module was even asked about', () => {
      // ARRANGE
      const path = 'docs/a.md';
      const expected = { governance: 'invisible', path: 'docs/a.md' };
      // ACT
      const actual = pathGovernance(path, []);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
