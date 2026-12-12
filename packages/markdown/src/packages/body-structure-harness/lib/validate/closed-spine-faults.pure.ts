import { invalidValue } from '../../../foundation/lib/config/selector-faults.pure.ts';
import type { UndefinedHeadings } from '../../section.ts';
import { closesSpine } from '../section/spine-closure.pure.ts';
import { fault } from './fault.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { isLevel } from './spine-faults.pure.ts';

const UNDEFINED_HEADINGS: Record<UndefinedHeadings, true> = { allow: true, forbid: true };

function isUndefinedHeadings(value: unknown): value is UndefinedHeadings {
  return typeof value === 'string' && Object.hasOwn(UNDEFINED_HEADINGS, value);
}

export function undefinedHeadingsFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return 'undefinedHeadings' in rule && !isUndefinedHeadings(rule.undefinedHeadings)
    ? [invalidValue(`${at}.undefinedHeadings`)]
    : [];
}

export function closedSpineFaults(rule: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  return isLevel(rule.maxLevel) && closesSpine(rule)
    ? [fault('CONFIG_MAX_LEVEL_ON_CLOSED_SPINE', `${at}.maxLevel`)]
    : [];
}
