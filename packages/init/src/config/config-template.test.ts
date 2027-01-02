import { describe, expect, it } from 'vitest';

import type { Answers, PlanInput } from '../plan/plan.types.ts';
import { GREENFIELD } from '../testing.ts';
import { configTemplate } from './config-template.pure.ts';
import { writtenIn } from './project-setup.testing.ts';

const inputWith = (answers: Answers, defaultBranch = 'main'): Pick<PlanInput, 'answers' | 'facts' | 'version'> => ({
  answers,
  facts: { ...GREENFIELD, defaultBranch },
  version: '9.9.9',
});

const LEARNINGS_RULE = 'docs/agents/skill-home/learnings/drive/records/';

describe('success cases', () => {
  it('shows every choice of the setup and maps each hook to its plan', () => {
    // ARRANGE
    const input = inputWith({ integrations: ['archgate', 'husky'], archgate: { packs: ['hmod'] } });
    // ACT
    const config = writtenIn(configTemplate(input));
    // ASSERT
    expect(config).toMatchObject({
      hancraftedVersion: '9.9.9',
      project: { baseBranch: 'main', documentFiles: ['*.md', 'docs/**/*.md'] },
      init: { integrations: ['archgate', 'husky'], lintRules: expect.arrayContaining(['complexity']) },
      adr: { packs: ['hmod'] },
      verify: { gitHooks: { 'pre-commit': 'commit', 'pre-push': 'push' } },
    });
  });

  it('governs the learnings store when the skills are installed', () => {
    // ARRANGE
    const input = inputWith({ integrations: ['markdown', 'skills'] });
    // ACT
    const text = configTemplate(input);
    // ASSERT
    expect(text).toContain(LEARNINGS_RULE);
  });
});

describe('failure cases', () => {
  it('names no rule for documents when markdown is not chosen', () => {
    // ARRANGE
    const input = inputWith({ integrations: ['skills'] });
    // ACT
    const config = writtenIn(configTemplate(input));
    // ASSERT
    expect(config).not.toHaveProperty('markdown');
  });

  it('switches off a hook that was not chosen', () => {
    // ARRANGE
    const input = inputWith({ integrations: ['husky'], husky: { hooks: ['pre-push'] } });
    // ACT
    const config = writtenIn(configTemplate(input));
    // ASSERT
    expect(config.verify?.gitHooks).toEqual({ 'pre-commit': false, 'pre-push': 'push' });
  });
});

describe('edge cases', () => {
  it.each(['true', '2.0', 'feature/it-is', 'release#1', "it's", 'null'])(
    'reads the branch %s back as text',
    (branch) => {
      // ARRANGE
      const input = inputWith({ integrations: [] }, branch);
      // ACT
      const config = writtenIn(configTemplate(input));
      // ASSERT
      expect(config.project?.baseBranch).toBe(branch);
    },
  );

  it('names no hook without husky, so a check before a command execution asks for none', () => {
    // ARRANGE
    const input = inputWith({ integrations: ['verify'] });
    // ACT
    const config = writtenIn(configTemplate(input));
    // ASSERT
    expect(config.verify?.gitHooks).toEqual({});
  });
});
