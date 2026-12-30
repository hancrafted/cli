import { describe, expect, it } from 'vitest';
import { publicText } from './public-text.pure.ts';

const NAMES = { homes: ['/Users/octo'], host: 'Octo-Mac.local', user: 'octo' };

const line = (text: string) => publicText(text, { names: NAMES, as: 'line', most: Infinity });

const lines = (text: string) => publicText(text, { names: NAMES, as: 'lines', most: Infinity });

const both = (text: string) => [line(text), lines(text)];

const UUID = '01234567-89AB-CDEF-0123-456789ABCDEF';

const MOST_CHARACTERS = 200_000;

const of = (part: string): string => part.repeat(Math.ceil(MOST_CHARACTERS / part.length));

describe('success cases', () => {
  it.each([
    [UUID, '<uuid>'],
    [`com.apple.PowerManagement.${UUID}.plist`, 'com.apple.PowerManagement.<uuid>.plist'],
    [`id_${UUID.toLowerCase()}_a, x${UUID}y`, 'id_<uuid>_a, x<uuid>y'],
    ['en0: 00:1c:42:ab:cd:ef up', 'en0: <mac> up'],
    ['MAC:00-1C-42-AB-CD-EF.', 'MAC:<mac>.'],
    ['at 0:1c:42:0:0:8 on en0', 'at <mac> on en0'],
    ['lladdr 00:1c:42:ff:fe:ab:cd:ef', 'lladdr <mac>'],
    ['inet 192.168.7.9 netmask', 'inet <ip> netmask'],
    ['http://10.0.0.7:8080/a and 10.0.0.0/8', 'http://<ip>:8080/a and <ip>/8'],
    ['(172.16.0.9) 192.168.001.007 10.0.0.7.52134', '(<ip>) <ip> <ip>.52134'],
    ['octo@10.0.0.7: denied', '<user>@<ip>: denied'],
    ['inet6 fe80::1c42:abff:fecd:ef01%en0 prefixlen 64', 'inet6 <ip>%en0 prefixlen 64'],
    ['[2001:DB8::7]:443, 2001:db8::/32', '[<ip>]:443, <ip>/32'],
    ['IPv6:2001:db8::7: denied', 'IPv6:<ip>: denied'],
    ['2001:db8:1:2:3:4:5:6 2001:db8:1:2:3:4:5:6:443', '<ip> <ip>'],
    ['fd12:3456::9 fe80::1 3fff::1', '<ip> <ip> <ip>'],
    ['::ffff:192.168.7.9 ::ffff:c0a8:709 64:ff9b::c0a8:709', '::ffff:<ip> <ip> 64:<ip>'],
  ])('masks what looks like an address or an identifier in %j', (text, expected) => {
    // ARRANGE
    const given = text;
    // ACT
    const actual = both(given);
    // ASSERT
    expect(actual).toEqual([expected, expected]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a colour', '\u001b[36m'],
    ['a colour, after the check wrote a space for the escape', ' [36m'],
    ['a zero byte', '\u0000'],
    ['a byte order mark', '\ufeff'],
    ['a zero-width space', '\u200b'],
    ['two characters that nobody sees', '\u200b\u2060'],
  ])('masks a value with %s before, after and between all its characters', (_name, unseen) => {
    // ARRANGE
    const values = [UUID, '00:1c:42:ab:cd:ef', '192.168.7.9', '2001:db8::7', '2001:db8:1:2:3:4:5:6'];
    const split = (value: string): string => `${unseen}${Array.from(value).join(unseen)}${unseen}`;
    // ACT
    const actual = values.map((value) => both(`by ${split(value)}up`));
    // ASSERT
    const expected = ['<uuid>', '<mac>', '<ip>', '<ip>', '<ip>'].map((mask) => `by ${mask}up`);
    expect(actual).toEqual(expected.map((each) => [each, each]));
  });

  it.each([
    ['a UUID', UUID.replace('-', ' - ').replace('4567', '4 567'), '<uuid>'],
    ['a MAC address', '00:1 c: 42:ab:cd :ef', '<mac>'],
  ])('masks %s in which the check wrote a space for a control character', (_name, split, mask) => {
    // ARRANGE
    const text = `by ${split} up`;
    // ACT
    const actual = both(text);
    // ASSERT
    expect(actual).toEqual([`by ${mask} up`, `by ${mask} up`]);
  });

  it('masks a coloured value that touches a word of the same letters', () => {
    // ARRANGE
    const text = '\u001b[1m00:1c:42:ab:cd:ef\u001b[0madded';
    // ACT
    const actual = both(text);
    // ASSERT
    expect(actual).toEqual(['<mac>added', '<mac>added']);
  });

  it('masks before it cuts, so no part of a value stays at the limit', () => {
    // ARRANGE
    const text = `${UUID} 192.168.7.9`;
    // ACT
    const actual = publicText(text, { names: NAMES, as: 'lines', most: 6 });
    // ASSERT
    expect(actual).toBe('…> <ip>');
  });

  it.each([
    ['at 12:30:45', '2026-12-30T12:30:45.123Z', '2026-12-30-12-30-45-123', '12:30:45-12:31:50'],
    ['a191dbf7', 'c7fbe41d0a6b4f7e8d9c0b1a2f3e4d5c6b7a8f90', 'sha256:0f1e2d3c4b5a69788796a5b4c3d2e1f0', 'dead-beef'],
    [
      '1.2.3',
      'v24.1.0-rc.1',
      '5.1.2 5.1.3 5.2.0',
      '1.2.3. 4 files',
      '131.0.6778.86',
      '1.2.3.4567',
      '2026.12.30.1',
      '0.5 0.6 0.7 0.8',
    ],
    ['std::string', 'a::b', 'add::dead::beef', 'Vec2::add', 'Cafe::add1', 'c2::add', 'Foo::dead:12:3', 'x::<T>'],
    ['c::12:3', 'a::dead:beefs', 'add::dead:beef::cafe'],
    ['file.ts:12:3', 'a.ts:2045:12:3', 'abc.cc:12:30', 'list[1::2]', 'list[::2]', 'a:b:c', '{a:1,b:2}'],
    ['127.0.0.1', '127.0.0.1:8080', 'http://[::1]:80/', '0.0.0.0:443', '::', '::ffff:127.0.0.1'],
  ])('leaves %j and the others of its kind as they are', (...texts) => {
    // ARRANGE
    const text = texts.join(', ');
    // ACT
    const actual = both(text);
    // ASSERT
    expect(actual).toEqual([text, text]);
  });
});

describe('edge cases', () => {
  it('takes four small numbers with dots for an address by mistake', () => {
    // ARRANGE
    const text = 'version 1.2.3.4';
    // ACT
    const actual = line(text);
    // ASSERT
    expect(actual).toBe('version <ip>');
  });

  it.each([
    ...[':', '1', '1:', '1:1:1:1: ', 'a::', '::a:', '2001:', '2001:1', 'fe80::1:', '1.', '1.1.1.', '11-', 'ab:cd:'],
    ...['a', 'abcdef12-', '01234567-89ab-', '\u0000', '1\u0000', 'a\u0000:\u0000', 'a ', '1   ', ': ', '\u001b]'],
  ])(
    'reads 200,000 characters of %j without a time that grows by their square',
    (part) => {
      // ARRANGE
      const texts = [of(part), `${of(part)}g`, `2001:${of(part)}`, `a${' '.repeat(MOST_CHARACTERS)}${part}`];
      // ACT
      const actual = texts.map((text) => lines(text).length);
      // ASSERT
      expect(actual).toHaveLength(texts.length);
    },
    3000,
  );
});
