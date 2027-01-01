import { describe, expect, it, onTestFinished } from 'vitest';
import { isolatedEnvironment } from './hancrafted.ts';

function runnerSets(name: string, value: string): void {
  const before = process.env[name];
  process.env[name] = value;
  onTestFinished(() => {
    if (before === undefined) delete process.env[name];
    else process.env[name] = before;
  });
}

describe('success cases', () => {
  it('gives the command a home and a git config of its own', () => {
    // ARRANGE
    const homeOfTheRunner = '/Users/someone';
    const systemConfigIsOff = '1';
    runnerSets('HOME', homeOfTheRunner);

    // ACT
    const environment = isolatedEnvironment();

    // ASSERT
    expect(environment.HOME).not.toBe(homeOfTheRunner);
    expect(environment.GIT_CONFIG_GLOBAL).toBe(`${environment.HOME}/.gitconfig`);
    expect(environment.GIT_CONFIG_NOSYSTEM).toBe(systemConfigIsOff);
  });
});

describe('failure cases', () => {
  it('keeps the terminal of the person who runs the tests from the command, so no tool colours its output', () => {
    // ARRANGE
    const [terminal, colourOfTheTerminal] = ['TERM', 'COLORTERM'];
    runnerSets('TERM', 'xterm-256color');
    runnerSets('COLORTERM', 'truecolor');

    // ACT
    const environment = isolatedEnvironment();

    // ASSERT
    expect(environment).not.toHaveProperty(terminal);
    expect(environment).not.toHaveProperty(colourOfTheTerminal);
  });
});

describe('edge cases', () => {
  it('lets a case name a terminal of its own', () => {
    // ARRANGE
    const terminalOfTheCase = 'dumb';
    runnerSets('TERM', 'xterm-256color');

    // ACT
    const environment = isolatedEnvironment({ TERM: terminalOfTheCase });

    // ASSERT
    expect(environment.TERM).toBe(terminalOfTheCase);
  });
});
