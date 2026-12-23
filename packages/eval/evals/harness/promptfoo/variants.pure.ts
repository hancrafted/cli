import { isRecord } from '../guards.pure.ts';
import type { CliChoice, Variant } from './variant.types.ts';

const isOptionalText = (value: unknown): boolean => value === undefined || typeof value === 'string';

const isChoice = (value: unknown): value is CliChoice =>
  isRecord(value) && typeof value.agent === 'string' && isOptionalText(value.model) && isOptionalText(value.effort);

const isVariant = (value: unknown): value is Variant =>
  isRecord(value) && isChoice(value.agent) && (value.judge === undefined || isChoice(value.judge));

export function variantNamed(variants: unknown, name: string): Variant {
  const declared = isRecord(variants) ? variants : {};
  const variant = declared[name];
  if (variant === undefined) {
    const known = Object.keys(declared);
    const listed = known.length === 0 ? 'the config declares none' : `the config declares ${known.join(', ')}`;
    throw new Error(`--variant ${name}: ${listed} under variants`);
  }
  if (!isVariant(variant)) {
    throw new Error(`variant ${name} needs agent, and optionally judge, each { agent, model, effort }`);
  }
  return variant;
}

export function withChoice(config: unknown, choice: CliChoice): Record<string, unknown> {
  const { agent: _agent, model: _model, effort: _effort, ...rest } = isRecord(config) ? config : {};
  return { ...rest, ...choice };
}

const described = ({ agent, model, effort }: CliChoice): string =>
  [`\`${agent}\``, ...(model === undefined ? [] : [`model \`${model}\``])]
    .concat(effort === undefined ? [] : [`effort \`${effort}\``])
    .join(', ');

export function cliLine(title: string, choices: readonly CliChoice[]): string | undefined {
  const distinct = [...new Set(choices.map(described))];
  return distinct.length === 0 ? undefined : `${title}: ${distinct.join('; ')}`;
}
