import type { Comparison } from '../comparison.types.ts';
import type { SkillCollection } from '../skill-install.types.ts';

interface ComparedProvider {
  readonly label?: string;
  readonly baselineFor?: string;
  readonly skills?: SkillCollection;
}

const invalid = (provider: ComparedProvider, problem: string): Error =>
  new Error(`provider ${provider.label ?? '(no label)'}: baselineFor '${provider.baselineFor}' ${problem}`);

function partnerOf(baseline: ComparedProvider, providers: readonly ComparedProvider[]): ComparedProvider {
  const partner = providers.find(({ label }) => label === baseline.baselineFor);
  if (partner === undefined) throw invalid(baseline, 'names no provider of this config by its label');
  if (partner.baselineFor !== undefined) throw invalid(baseline, 'names a provider that is a baseline itself');
  return partner;
}

function withheldFrom(baseline: ComparedProvider, partner: ComparedProvider): readonly string[] {
  const [left, right] = [baseline.skills, partner.skills];
  if (left === undefined || right === undefined || left.folder !== right.folder) {
    throw invalid(baseline, 'needs skills with the same from folder on both providers');
  }
  const withheld = left.except.filter((name) => !right.except.includes(name));
  if (withheld.length === 0)
    throw invalid(baseline, 'leaves out no skill that its partner installs; name one in except');
  return withheld;
}

function comparisonOf(baseline: ComparedProvider, providers: readonly ComparedProvider[]): Comparison {
  if (baseline.label === undefined) throw invalid(baseline, 'needs a label on the baseline provider');
  const partner = partnerOf(baseline, providers);
  return { principle: baseline.baselineFor ?? '', baseline: baseline.label, skills: withheldFrom(baseline, partner) };
}

export interface Compared {
  readonly comparisons: readonly Comparison[];
  readonly withPrinciple: readonly string[];
}

function labelsWithPrinciple(providers: readonly ComparedProvider[]): string[] {
  return providers
    .filter(({ baselineFor }) => baselineFor === undefined)
    .map(({ label }) => {
      if (label === undefined) throw new Error('a config with a baselineFor needs a label on every provider');
      return label;
    });
}

export function comparisonsOf(providers: readonly ComparedProvider[]): Compared {
  const comparisons = providers
    .filter(({ baselineFor }) => baselineFor !== undefined)
    .map((baseline) => comparisonOf(baseline, providers));
  const principles = comparisons.map(({ principle }) => principle);
  const twice = principles.find((name, index) => principles.indexOf(name) !== index);
  if (twice !== undefined) throw new Error(`two providers name baselineFor '${twice}'; one provider has one baseline`);
  return { comparisons, withPrinciple: comparisons.length === 0 ? [] : labelsWithPrinciple(providers) };
}
