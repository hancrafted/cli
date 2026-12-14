import type { Digest } from './part.types.ts';

const SQUARE_ROOT_PRIMES = 8;
const ROUND_COUNT = 64;
const BLOCK_BYTES = 64;
const WORD_RANGE = 2 ** 32;

function firstPrimes(count: number): number[] {
  const primes: number[] = [];
  for (let candidate = 2; primes.length < count; candidate += 1) {
    if (primes.every((prime) => candidate % prime !== 0)) primes.push(candidate);
  }
  return primes;
}

const fractionWord = (root: number): number => Math.floor((root - Math.floor(root)) * WORD_RANGE);

const PRIMES = firstPrimes(ROUND_COUNT);
const INITIAL = PRIMES.slice(0, SQUARE_ROOT_PRIMES).map((prime) => fractionWord(Math.sqrt(prime)));
const ROUNDS = PRIMES.map((prime) => fractionWord(Math.cbrt(prime)));

const rotateRight = (word: number, bits: number): number => (word >>> bits) | (word << (32 - bits));

function pad(bytes: Uint8Array): DataView {
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / BLOCK_BYTES) * BLOCK_BYTES);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bitCount = bytes.length * 8;
  view.setUint32(padded.length - 8, Math.floor(bitCount / WORD_RANGE));
  view.setUint32(padded.length - 4, bitCount >>> 0);
  return view;
}

function schedule(view: DataView, offset: number): number[] {
  const words: number[] = [];
  for (let index = 0; index < 16; index += 1) words.push(view.getUint32(offset + index * 4));
  for (let index = 16; index < ROUND_COUNT; index += 1) {
    const early = words[index - 15];
    const late = words[index - 2];
    const sigma0 = rotateRight(early, 7) ^ rotateRight(early, 18) ^ (early >>> 3);
    const sigma1 = rotateRight(late, 17) ^ rotateRight(late, 19) ^ (late >>> 10);
    words.push((words[index - 16] + sigma0 + words[index - 7] + sigma1) >>> 0);
  }
  return words;
}

function compress(state: readonly number[], words: readonly number[]): number[] {
  let [a, b, c, d, e, f, g, h] = state as [number, number, number, number, number, number, number, number];
  for (let index = 0; index < ROUND_COUNT; index += 1) {
    const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
    const choice = (e & f) ^ (~e & g);
    const first = (h + sum1 + choice + ROUNDS[index] + words[index]) >>> 0;
    const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const second = (sum0 + majority) >>> 0;
    h = g;
    g = f;
    f = e;
    e = (d + first) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (first + second) >>> 0;
  }
  return [a, b, c, d, e, f, g, h].map((word, index) => (state[index] + word) >>> 0);
}

function sha256Hex(bytes: Uint8Array): string {
  const view = pad(bytes);
  let state = INITIAL;
  for (let offset = 0; offset < view.byteLength; offset += BLOCK_BYTES) {
    state = compress(state, schedule(view, offset));
  }
  return state.map((word) => word.toString(16).padStart(8, '0')).join('');
}

const foldLineEndings = (text: string): string => text.replaceAll('\r\n', '\n');

export const digest = (text: string): Digest =>
  `sha256:${sha256Hex(new TextEncoder().encode(foldLineEndings(text)))}` as Digest;
