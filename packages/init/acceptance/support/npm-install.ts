import { readFileSync, writeFileSync } from 'node:fs';

const specs = process.argv.slice(3).filter((argument) => !argument.startsWith('-'));

function savedRange(range: string): string {
  if (range === '' || range === 'latest') return '~1.0.0';
  if (/^\d+$/.test(range)) return `~${range}.0.0`;
  return /^\d/.test(range) ? `~${range}` : range;
}

function saved(spec: string): readonly [string, string] {
  const at = spec.lastIndexOf('@');
  return at > 0 ? [spec.slice(0, at), savedRange(spec.slice(at + 1))] : [spec, savedRange('')];
}

const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies?: Record<string, string> };
const devDependencies = { ...manifest.devDependencies, ...Object.fromEntries(specs.map(saved)) };
writeFileSync('package.json', `${JSON.stringify({ ...manifest, devDependencies }, null, 2)}\n`);
