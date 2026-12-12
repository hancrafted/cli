import type { BodyStructureFault, BodyStructureFaultCode } from './fault.types.ts';

export function fault(code: BodyStructureFaultCode, location: string): BodyStructureFault {
  return { code, location };
}
