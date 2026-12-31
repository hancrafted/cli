import { describe, expect, it } from 'vitest';
import { answerOf, type Case, prepare } from './cases.ts';
import { git, temporaryFolder, writeFiles } from './hancrafted.ts';

const INPUT = {
  'input/place.txt': 'in {{project}} with {{node}} and {{PATH}}\n',
  'input/time.txt': 'at {{any}} o clock\n',
  'input/commit.txt': 'the commit {{topic}}\n',
};

function caseThat(command: string, output: Readonly<Record<string, string>> = {}): Case {
  const folder = temporaryFolder();
  const run = JSON.stringify(['sh', '-c', command]);
  writeFiles(folder, { 'case.yaml': `title: a case\nrun: ${run}\nexit: 0\n`, ...INPUT, ...output });
  return { title: 'a case', suite: folder, folder };
}

describe('success cases', () => {
  it('leaves an input file with a placeholder as it is', () => {
    // ARRANGE
    const prepared = prepare(caseThat('true'));

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it('fills the placeholders of an output file and accepts its open text', () => {
    // ARRANGE
    const command = 'echo "in $PWD at $(date)" > new.txt';
    const prepared = prepare(caseThat(command, { 'output/new.txt': 'in {{project}} at {{any}}\n' }));

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['open text', 'time.txt', "sed 's/at .* o clock/at 7 o clock/' time.txt > new && mv new time.txt"],
    ['a word of the suite', 'commit.txt', "sed 's/{.topic}}/1234/' commit.txt > new && mv new commit.txt"],
    ['the folder of the project', 'place.txt', 'sed "s|{.project}}|$PWD|" place.txt > new && mv new place.txt'],
  ])('notices a command that changes %s in an input file', (_label, path, command) => {
    // ARRANGE
    const prepared = prepare(caseThat(command), { words: () => ({ topic: '1234' }) });

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer.files[path]).not.toBe(prepared.expected.files[path]);
  });
});

describe('edge cases', () => {
  it('names a new file that the case does not expect', () => {
    // ARRANGE
    const prepared = prepare(caseThat('echo surprise > surprise.txt'));

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer.files).toEqual({ ...prepared.expected.files, 'surprise.txt': 'surprise\n' });
  });

  it('keeps Git from tidying a project in the background, while a test copies it', () => {
    // ARRANGE
    const project = temporaryFolder();
    git(project, 'init');

    // ACT
    const settings = ['gc.auto', 'maintenance.auto'].map((name) => git(project, 'config', '--get', name));

    // ASSERT
    expect(settings).toEqual(['0', 'false']);
  });
});
