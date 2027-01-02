import type { ConfigKey } from '@hancrafted/kernel';

import { keyFault, noneOf } from '../../../foundation/lib/config/key-faults.pure.ts';
import type { UnknownHeadings } from '../../section.ts';
import { closesSpine } from '../section/spine-closure.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';
import { isLevel } from './spine-faults.pure.ts';

const UNKNOWN_HEADINGS: Record<UnknownHeadings, true> = { allowed: true, forbidden: true };

function isUnknownHeadings(value: unknown): value is UnknownHeadings {
  return typeof value === 'string' && Object.hasOwn(UNKNOWN_HEADINGS, value);
}

export function unknownHeadingsFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  return 'unknownHeadings' in rule && !isUnknownHeadings(rule.unknownHeadings)
    ? [noneOf([...at, 'unknownHeadings'], UNKNOWN_HEADINGS)]
    : [];
}

export function closedSpineFaults(rule: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  const wayOut = 'says nothing beside unknownHeadings: forbidden; remove it';
  return isLevel(rule.maxLevel) && closesSpine(rule)
    ? [keyFault('CONFIG_MAX_LEVEL_ON_CLOSED_SPINE', [...at, 'maxLevel'], wayOut)]
    : [];
}
