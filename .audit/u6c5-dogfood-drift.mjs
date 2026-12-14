import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, skill = 'ask-matt', dependency = 'fallow', older = '~3.50.0'] = process.argv.slice(2);
const sha = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
const json = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const save = (file, value) => writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);

const manifest = json('.hancrafted/manifest.json');
const lock = json('skills-lock.json');
const manifestOfPackage = json('package.json');

manifestOfPackage.devDependencies[dependency] = older;
save('package.json', manifestOfPackage);
manifest.parts[`json:package.json#/devDependencies/${dependency}`] = { digest: sha(JSON.stringify(older)), policy: 'tool' };

lock.skills[skill] = { ...lock.skills[skill], ref: 'older-ref', computedHash: 'older-hash' };
save('skills-lock.json', lock);
manifest.parts[`skill:${skill}`] = { ...manifest.parts[`skill:${skill}`], digest: sha(JSON.stringify(lock.skills[skill])) };

save('.hancrafted/manifest.json', manifest);
