import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { budgetBreachFails } from './budget-breach.pure.ts';

const underCi = (variables: Record<string, string>): boolean =>
  memoryPorts({ variables }).machine.continuousIntegration;

describe('success cases', () => {
  describe('budgetBreachFails', () => {
    it('lets a warning plan pass a breach on a developer machine', () => {
      // ARRANGE
      const variables = {};
      // ACT
      const actual = budgetBreachFails('warn', underCi(variables));
      // ASSERT
      expect(actual).toBe(false);
    });

    it('fails every breach under continuous integration', () => {
      // ARRANGE
      const variables = { CI: 'true' };
      // ACT
      const actual = [budgetBreachFails('warn', underCi(variables)), budgetBreachFails('fail', underCi(variables))];
      // ASSERT
      expect(actual).toEqual([true, true]);
    });
  });
});

describe('failure cases', () => {
  describe('budgetBreachFails', () => {
    it('fails a breach in a failing plan on a developer machine', () => {
      // ARRANGE
      const variables = {};
      // ACT
      const actual = budgetBreachFails('fail', underCi(variables));
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('budgetBreachFails', () => {
    it('treats an empty CI variable as a developer machine', () => {
      // ARRANGE
      const variables = { CI: '' };
      // ACT
      const actual = budgetBreachFails('warn', underCi(variables));
      // ASSERT
      expect(actual).toBe(false);
    });

    it('treats CI=false and CI=0 as a developer machine', () => {
      // ARRANGE
      const values = ['false', 'FALSE', '0'];
      // ACT
      const actual = values.map((CI) => budgetBreachFails('warn', underCi({ CI })));
      // ASSERT
      expect(actual).toEqual([false, false, false]);
    });
  });
});
