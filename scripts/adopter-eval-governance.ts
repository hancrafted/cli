import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { invoke, note } from './adopter-eval-process.ts';

const REFINE_SOURCE = resolve('packages/eval/skills/refine');

export async function checkCopiedSkillIsGoverned(binary: string, parent: string): Promise<string[]> {
  const problems: string[] = [];
  const folder = join(parent, 'copied-skill');
  const skill = join(folder, 'skills', 'refine', 'SKILL.md');
  cpSync(REFINE_SOURCE, join(folder, 'skills', 'refine'), { recursive: true });
  const check = () => invoke({ command: binary, args: ['markdown', 'check', '--each', 'skills'], cwd: folder });
  const clean = await check();
  if (clean.code !== 0) problems.push(note('markdown check --each skills on a copied refine', clean));
  writeFileSync(skill, readFileSync(skill, 'utf8').replace('## Overview', '## Summary'));
  const broken = await check();
  if (broken.code !== 1)
    problems.push(note('markdown check --each skills on a copied refine with a renamed heading', broken));
  return problems;
}
