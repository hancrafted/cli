import { describe, expect, it } from 'vitest';

import { memoryPorts } from './memory-ports.impure.ts';
import { nodeMachine } from './node-machine.impure.ts';

const underCi = (value: string | undefined): boolean => nodeMachine({ CI: value }).continuousIntegration;

describe('success cases', () => {
  describe('continuousIntegration', () => {
    it('is on for the values CI services set', () => {
      // ARRANGE
      const values = ['true', 'TRUE', '1', 'yes', 'woodpecker'];
      // ACT
      const actual = values.map(underCi);
      // ASSERT
      expect(actual).toEqual([true, true, true, true, true]);
    });

    it('reads the same in the memory machine as in the node machine', () => {
      // ARRANGE
      const values = ['true', 'false', '0', ''];
      // ACT
      const actual = values.map((CI) => memoryPorts({ variables: { CI } }).machine.continuousIntegration);
      // ASSERT
      expect(actual).toEqual(values.map(underCi));
    });
  });
});

describe('failure cases', () => {
  describe('continuousIntegration', () => {
    it('is off for CI=false and CI=0 in any case, which a developer sets to say this is not CI', () => {
      // ARRANGE
      const values = ['false', 'False', 'FALSE', '0', ' false '];
      // ACT
      const actual = values.map(underCi);
      // ASSERT
      expect(actual).toEqual([false, false, false, false, false]);
    });
  });
});

describe('edge cases', () => {
  describe('continuousIntegration', () => {
    it('is off when CI is unset or empty', () => {
      // ARRANGE
      const values = [undefined, '', '  '];
      // ACT
      const actual = values.map(underCi);
      // ASSERT
      expect(actual).toEqual([false, false, false]);
    });
  });
});
