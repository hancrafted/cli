import { createHash } from 'node:crypto';
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { skillFolderHash } from '../packages/init/src/update/skill-folder.pure.ts';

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

const UNHASHED = ['.git', '__pycache__', '__pypackages__'];
const filesOf = (folder, prefix = '') =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return UNHASHED.includes(entry.name) ? [] : filesOf(path, `${prefix}${entry.name}/`);
    return entry.isFile() && entry.name !== 'metadata.json' ? [[`${prefix}${entry.name}`, readFileSync(path)]] : [];
  });

const folder = join(dir, '.agents/skills', skill);
appendFileSync(join(folder, 'SKILL.md'), '\nA line the older pinned version had.\n');
const olderHash = skillFolderHash(filesOf(folder), (data) => createHash('sha256').update(data).digest('hex'));
lock.skills[skill] = { ...lock.skills[skill], ref: 'older-ref', computedHash: olderHash };
save('skills-lock.json', lock);
manifest.parts[`skill:${skill}`] = { ...manifest.parts[`skill:${skill}`], digest: sha(JSON.stringify(lock.skills[skill])) };

save('.hancrafted/manifest.json', manifest);
