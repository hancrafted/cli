import type { PackageJsonPatch } from '../plan/plan.types.ts';
import { jsonPrinter } from '../update/json-pointer.pure.ts';
import type { JsonObject } from '../plan/plan.types.ts';
import { keepingLayout } from './keep-layout.pure.ts';

export function minimalPackageJson(name: string): string {
  return `${JSON.stringify({ name, version: '0.0.0', private: true }, null, 2)}\n`;
}

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function mergedPackageJson(text: string, patches: readonly PackageJsonPatch[]): string {
  return keepingLayout(text, (body = '') => {
    const document: unknown = JSON.parse(body);
    if (!isObject(document)) throw new Error('package.json: existing JSON is not an object, refusing to merge into it');
    const scripts = Object.assign({}, document.scripts, ...patches.map((patch) => patch.scripts)) as JsonObject;
    return jsonPrinter(body, document)({ ...document, scripts });
  });
}
