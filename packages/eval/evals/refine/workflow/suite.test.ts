import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { isSuite } from '../../core/suites.ts';
import suite from './suite.ts';

const WORKFLOW_FILE = 'docs/agents/skill-home/refine/workflow.yml';

async function workflowOf(caseId: string): Promise<Record<string, unknown>> {
  const testCase = suite.cases.find(({ id }) => id === caseId);
  const text = await readFile(path.join(testCase?.fixture ?? '', WORKFLOW_FILE), 'utf8');
  return parse(text) as Record<string, unknown>;
}

describe('refine/workflow suite', () => {
  describe('success cases', () => {
    it('is a Suite the runner can discover, with a control and one case per toggle', () => {
      // ARRANGE
      const expected = ['control', 'recommend-off', 'teaching-principles', 'models-light-sonnet'];

      // ACT
      const ids = suite.cases.map(({ id }) => id);

      // ASSERT
      expect(isSuite(suite)).toBe(true);
      expect(ids).toEqual(expected);
    });

    it('sets each toggle in its own fixture and leaves the control on the defaults', async () => {
      // ARRANGE
      const expected = {
        control: { recommend: 'on', teaching: [], light: 'haiku' },
        'recommend-off': { recommend: 'off', teaching: [], light: 'haiku' },
        'teaching-principles': { recommend: 'on', teaching: ['principles'], light: 'haiku' },
        'models-light-sonnet': { recommend: 'on', teaching: [], light: 'sonnet' },
      };

      // ACT
      const actual = Object.fromEntries(
        await Promise.all(
          Object.keys(expected).map(async (id) => {
            const workflow = await workflowOf(id);
            return [
              id,
              {
                recommend: workflow.recommend,
                teaching: workflow.teaching,
                light: (workflow.models as { light: string }).light,
              },
            ];
          }),
        ),
      );

      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('failure cases', () => {
    it('keeps every toggle fixture equal to the control except its one key', async () => {
      // ARRANGE
      const control = await workflowOf('control');
      const changedKeys = {
        'recommend-off': 'recommend',
        'teaching-principles': 'teaching',
        'models-light-sonnet': 'models',
      };

      // ACT
      const differing = await Promise.all(
        Object.entries(changedKeys).map(async ([id, key]) => {
          const workflow = await workflowOf(id);
          return Object.keys({ ...control, ...workflow })
            .filter((name) => JSON.stringify(control[name]) !== JSON.stringify(workflow[name]))
            .every((name) => name === key);
        }),
      );

      // ASSERT
      expect(differing).toEqual([true, true, true]);
    });
  });

  describe('edge cases', () => {
    it('sends the same message to the control and every toggle, so only the key differs', () => {
      // ARRANGE
      const messages = new Set(suite.cases.map(({ message }) => message));

      // ACT
      const distinct = messages.size;

      // ASSERT
      expect(distinct).toBe(1);
    });
  });
});
