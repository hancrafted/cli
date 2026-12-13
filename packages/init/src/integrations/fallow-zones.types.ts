import type { JsonObject } from '../plan/plan.types.ts';

export interface Zone extends JsonObject {
  name: string;
  patterns: string[];
  publicFiles: string[];
}

export interface ZoneRule extends JsonObject {
  from: string;
  allow: string[];
  allowTypeOnly: string[];
}

export interface ZoneModel {
  zones: Zone[];
  rules: ZoneRule[];
  noBuiltinZones: string[];
}
