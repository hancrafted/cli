import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  commitAll,
  commitFiles,
  filesIn,
  has,
  MANIFEST_FILE,
  type Project,
  read,
  run,
  setUpProject,
} from './support/project.ts';

const FORMAT_CONFIG = '.oxfmtrc.json';
const WORKFLOW = '.github/workflows/ci.yml';
const OWN = '{ "printWidth": 77 }\n';

function handMadeProject(): { project: Project; shipped: string } {
  const project = setUpProject('oxfmt,github-ci');
  const shipped = read(project, FORMAT_CONFIG);
  for (const path of [MANIFEST_FILE, WORKFLOW]) rmSync(join(project.folder, path));
  commitFiles(project, { [FORMAT_CONFIG]: OWN });
  return { project, shipped };
}

describe('success cases', () => {
  describe('update --adopt', () => {
    it('reports what differs and what is missing, and writes nothing', () => {
      // ARRANGE
      const { project } = handMadeProject();
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update', '--adopt']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/differs.*\.oxfmtrc\.json/);
      expect(stdout).toMatch(/missing.*ci\.yml/);
      expect(filesIn(project.folder)).toEqual(before);
    });

    it('with --keep keeps the own file, creates what is missing and makes later updates plain', () => {
      // ARRANGE
      const { project } = handMadeProject();
      // ACT
      const { status } = run(project, ['update', '--adopt', `--keep=${FORMAT_CONFIG}`]);
      commitAll(project);
      const check = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, FORMAT_CONFIG)).toBe(OWN);
      expect(has(project, WORKFLOW)).toBe(true);
      expect(check.status).toBe(0);
    });

    it('with --force takes the shipped text and makes later updates plain', () => {
      // ARRANGE
      const { project, shipped } = handMadeProject();
      // ACT
      const { status } = run(project, ['update', '--adopt', `--force=${FORMAT_CONFIG}`]);
      commitAll(project);
      const check = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, FORMAT_CONFIG)).toBe(shipped);
      expect(check.status).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('update --adopt', () => {
    it('exits 2 on a project that already has a manifest and changes nothing', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update', '--adopt']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain(MANIFEST_FILE);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('update --adopt with an answer for another file', () => {
    it('refuses, names the file without an answer and changes nothing', () => {
      // ARRANGE
      const { project } = handMadeProject();
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update', '--adopt', `--force=${WORKFLOW}`]);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.oxfmtrc\.json/);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});
