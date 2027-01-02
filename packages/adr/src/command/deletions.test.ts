import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';
import { settingsWith } from './settings.testing.ts';

const ROOT = 'packages/adr/packs';
const FOLDER = '.archgate/adrs';
const SHIPPED_RULE = 'export default { rules: {} };\n';
const adr = (id: string): string => `---\ntype: adr\nid: ${id}\ntitle: 'Any'\npaths: []\n---\n\n# Any\n`;
const { hash } = memoryPorts();
const ASSETS = {
  [`${ROOT}/packs.json`]: JSON.stringify({
    domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
    packs: [
      { id: 'core', label: 'Core', optional: false, adrs: ['HADR-001'] },
      { id: 'hmod', label: 'Modules', optional: true, adrs: ['HMOD-001'] },
    ],
    history: ['HADR-001-any', 'HADR-002-gone', 'HMOD-001-any'],
    retiredRules: { 'HADR-001-any.rules.ts': [hash.sha256('first release\n'), hash.sha256(SHIPPED_RULE)] },
    supportingFiles: [],
  }),
  [`${ROOT}/adrs/HADR-001-any.md`]: adr('HADR-001'),
  [`${ROOT}/adrs/HMOD-001-any.md`]: adr('HMOD-001'),
};

async function linesFor(file: string, text: string, ...flags: string[]): Promise<string[]> {
  const lines: string[] = [];
  const io: Io = {
    out: (line) => void lines.push(line),
    err: (line) => void lines.push(line),
    readStdin: async () => '',
  };
  const files = {
    '/project/.git': 'gitdir: elsewhere',
    [`/project/${FOLDER}/${file}`]: text,
  };
  const ports = memoryPorts({ assets: ASSETS, files });
  await createAdrCommand(ports, settingsWith([])).run(['sync', ...flags], io, placeAt('/project' as AbsolutePath));
  return lines.map((line) => line.trimEnd()).filter((line) => line.includes(file));
}

const RULE = 'HADR-001-any.rules.ts';
const DROPPED = 'HMOD-001-any.md';
const MOVED = 'its rule is now in .archgate/oxlint-plugin/';
const NOT_SHIPPED = 'a pack ADR the selected packs do not ship';
const EDITED = 'its text differed from the shipped one';

describe('success cases', () => {
  it.each([
    [RULE, SHIPPED_RULE, MOVED],
    [RULE, 'first release\n', MOVED],
    [RULE, SHIPPED_RULE.replaceAll('\n', '\r\n'), MOVED],
    [DROPPED, adr('HMOD-001'), NOT_SHIPPED],
  ])('says why it deletes %s with the text %j', async (file, text, reason) => {
    // ARRANGE
    const expected = [`deleted ${FOLDER}/${file} (${reason})`];
    // ACT
    const actual = await linesFor(file, text);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    [RULE, MOVED],
    [DROPPED, NOT_SHIPPED],
  ])('says that the deleted %s held an edit', async (file, reason) => {
    // ARRANGE
    const expected = [`deleted ${FOLDER}/${file} (${reason}; ${EDITED})`];
    // ACT
    const actual = await linesFor(file, 'edited by hand\n');
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.each([RULE, DROPPED])('warns in --check that the sync deletes the edit in %s', async (file) => {
    // ARRANGE
    const expected = [
      `${FOLDER}/${file} is retired and still present; adr sync deletes it, and its text differs from the shipped one`,
    ];
    // ACT
    const actual = await linesFor(file, 'edited by hand\n', '--check');
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('claims no edit of an ADR whose shipped text the packs hold no more', async () => {
    // ARRANGE
    const file = 'HADR-002-gone.md';
    // ACT
    const actual = await linesFor(file, 'any text\n');
    // ASSERT
    expect(actual).toEqual([`deleted ${FOLDER}/${file} (${NOT_SHIPPED})`]);
  });
});
