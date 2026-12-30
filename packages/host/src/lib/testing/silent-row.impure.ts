export const silentRow = (silence: string): string => `#!${process.execPath}
const { closeSync, existsSync, openSync, writeSync } = require('node:fs');
const clock = new Int32Array(new SharedArrayBuffer(4));
for (let number = 0; ; number += 1) {
  writeSync(1, number + ' ' + Math.floor(performance.now()) + '\\n');
  try {
    if (!existsSync('${silence}')) closeSync(openSync(process.argv.at(-2) + '/' + number, 'wx'));
  } catch {}
  Atomics.wait(clock, 0, 0, 2);
}
`;
