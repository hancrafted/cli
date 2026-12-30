import {
  eachMatch,
  HEX,
  inOrder,
  oneOf,
  times,
  UNSEEN,
  UNSEEN_OR_SPACES,
  withOneMarkInARow,
  withoutUnseen,
} from './split-characters.pure.ts';
import { withoutIp6 } from './without-ip6.pure.ts';

const IP = '<ip>';

const TELL_NOTHING: ReadonlySet<string> = new Set(['127.0.0.1', '0.0.0.0']);

const UUID_GROUPS = [8, 4, 4, 4, 12].map((digits) => inOrder(times(digits, HEX), UNSEEN_OR_SPACES));

const EACH_UUID = eachMatch(inOrder(UUID_GROUPS, `${UNSEEN_OR_SPACES}-${UNSEEN_OR_SPACES}`));

const sixOrMore = (digits: string, sign: string, between: string): string =>
  `(?<!${HEX})${digits}(?:${between}${sign}${between}${digits}){5,}(?!${HEX})`;

const eachMac = (between: string): RegExp =>
  eachMatch(
    oneOf([
      sixOrMore(`${HEX}(?:${between}${HEX})?`, ':', between),
      sixOrMore(inOrder([HEX, HEX], between), '-', between),
    ]),
  );

const EACH_MAC = eachMac(UNSEEN);

const EACH_MAC_SPLIT_BY_SPACES = eachMac(UNSEEN_OR_SPACES);

const UP_TO_255 = oneOf([
  inOrder(['2', '5', '[0-5]'], UNSEEN),
  inOrder(['2', '[0-4]', '[0-9]'], UNSEEN),
  `(?:[01]${UNSEEN})?[0-9](?:${UNSEEN}[0-9])?`,
]);

const EACH_IP4 = eachMatch(`(?<![0-9])${inOrder(times(4, UP_TO_255), String.raw`${UNSEEN}\.${UNSEEN}`)}(?![0-9])`);

export function withoutIdentifiers(text: string): string {
  const masked = withOneMarkInARow(text)
    .replace(EACH_UUID, '<uuid>')
    .replace(EACH_IP4, (address) => (TELL_NOTHING.has(withoutUnseen(address)) ? address : IP));
  return withoutIp6(masked, IP).replace(EACH_MAC, '<mac>').replace(EACH_MAC_SPLIT_BY_SPACES, '<mac>');
}
