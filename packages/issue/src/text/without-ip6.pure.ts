import { eachMatch, HEX, inOrder, oneOf, UNSEEN, withoutUnseen } from './split-characters.pure.ts';

const PART_OF_A_WORD = String.raw`[\p{L}\p{N}]`;

const COLON = `${UNSEEN}:${UNSEEN}`;

const GROUP = `${HEX}(?:${UNSEEN}${HEX}){0,3}`;

const GROUP_OR_PORT = `${HEX}(?:${UNSEEN}${HEX})*`;

const FIRST_GROUP_IN_USE = oneOf([
  inOrder(['[23]', HEX, HEX, HEX], UNSEEN),
  inOrder(['f', '[cdf]', HEX, HEX], UNSEEN),
  inOrder(['f', 'e', '[89ab]', HEX], UNSEEN),
]);

const EACH_SHORT_ONE_IN_USE = eachMatch(
  `(?<!${HEX})${FIRST_GROUP_IN_USE}(?:${COLON}${GROUP}){0,6}${COLON}:(?:${UNSEEN}${GROUP_OR_PORT}(?:${COLON}(?::${UNSEEN})?${GROUP_OR_PORT})*)?`,
);

const EACH_WHOLE_ONE = eachMatch(`(?<!${HEX})${GROUP}(?:${COLON}${GROUP}){7,}(?!${HEX})`);

const EACH_OTHER_SHORT_ONE = eachMatch(
  `(?<!${PART_OF_A_WORD}|:)(?:${GROUP}(?:${COLON}${GROUP}){0,5})?${COLON}:${UNSEEN}${GROUP}(?:${COLON}${GROUP}){0,5}(?!${PART_OF_A_WORD}|::)`,
);

const LEAST_GROUPS_OF_OTHERS = 3;

const groupsOf = (address: string): readonly string[] => withoutUnseen(address).split(/:+/).filter(Boolean);

const isMacAddress = (groups: readonly string[]): boolean => groups.every((group) => group.length === 2);

const isNoCode = (groups: readonly string[]): boolean =>
  groups.length >= LEAST_GROUPS_OF_OTHERS && groups.some((group) => group.length === 4);

export const withoutIp6 = (text: string, placeholder: string): string =>
  text
    .replace(EACH_SHORT_ONE_IN_USE, placeholder)
    .replace(EACH_WHOLE_ONE, (address) => (isMacAddress(groupsOf(address)) ? address : placeholder))
    .replace(EACH_OTHER_SHORT_ONE, (address) => (isNoCode(groupsOf(address)) ? placeholder : address));
