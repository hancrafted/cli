import { describe, expect, it } from 'vitest';
import { after, fileOf, jevStandIn, KEY, resultOf, score } from './testing/score-world.impure.ts';

const SERVICE = 'hancrafted-requesty';

const keysIn = (asked: readonly { readonly headers: Record<string, string> }[]): readonly (string | undefined)[] => [
  ...new Set(asked.map(({ headers }) => headers.Authorization)),
];

describe('success cases', () => {
  it('asks the keychain once for the key of all cases', async () => {
    // ARRANGE
    const services: string[] = [];
    const jev = jevStandIn();
    const keychain = { [SERVICE]: KEY };
    // ACT
    await after(await score(), '--jev', { keychain, keychainAsked: (name) => services.push(name), fetch: jev.fetch });
    // ASSERT
    expect([services, jev.asked.length, keysIn(jev.asked)]).toEqual([[SERVICE], 4, [`Bearer ${KEY}`]]);
  });

  it('takes a key in the environment first and then leaves the keychain alone', async () => {
    // ARRANGE
    const services: string[] = [];
    const jev = jevStandIn();
    const keychain = { [SERVICE]: 'sk-made-up-saved' };
    const world = { apiKey: KEY, keychain, keychainAsked: (name: string) => services.push(name), fetch: jev.fetch };
    // ACT
    await after(await score(), '--jev', world);
    // ASSERT
    expect([services, keysIn(jev.asked)]).toEqual([[], [`Bearer ${KEY}`]]);
  });
});

describe('failure cases', () => {
  it.each([
    ['no key anywhere', {}],
    ['a blank key in the environment and none in the keychain', { apiKey: ' ' }],
  ])('sends nothing and leaves the result as it was with %s', async (_what, world) => {
    // ARRANGE
    const first = await score();
    const jev = jevStandIn();
    // ACT
    const actual = await after(first, '--jev', { ...world, fetch: jev.fetch });
    // ASSERT
    expect([actual.code, jev.asked, actual.textOf('.json')]).toEqual([2, [], first.textOf('.json')]);
    expect(actual.err).toContain(`the keychain gave no usable one for the service ${SERVICE}`);
  });

  it('says how to store the key without typing it into the command line', async () => {
    // ARRANGE
    const expected = `security add-generic-password -U -a "$USER" -s ${SERVICE} -T "" -w\``;
    // ACT
    const actual = await after(await score(), '--jev');
    // ASSERT
    expect(actual.err).toContain(expected);
  });
});

describe('edge cases', () => {
  it('asks for no key when every case has an answer of Jev', async () => {
    // ARRANGE
    const services: string[] = [];
    const answered = await after(await score(), '--jev', { apiKey: KEY, fetch: jevStandIn().fetch });
    // ACT
    const actual = await after(answered, '--jev', { keychainAsked: (name) => services.push(name) });
    // ASSERT
    expect([services, resultOf(actual)]).toEqual([[], resultOf(answered)]);
    expect(fileOf(actual)).toBe(fileOf(answered));
  });
});
