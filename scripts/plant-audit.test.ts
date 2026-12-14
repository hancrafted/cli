import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plantScriptFaults, plantTableFaults } from './plant-audit.ts';

const auditFolder = resolve(import.meta.dirname, '..', '.audit');
const SOURCING_HEADER = [
  'AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
  'cd "$AUDIT_DIR/.." || exit 9',
  '. "$AUDIT_DIR/lib/plant.sh"',
].join('\n');
const auditFiles = (suffix: string): string[] => readdirSync(auditFolder).filter((name) => name.endsWith(suffix));

describe('success cases', () => {
  describe('plantScriptFaults', () => {
    it('accepts a script that sources the shared helper and enters its own folder', () => {
      // ARRANGE
      const script = `#!/usr/bin/env bash\n${SOURCING_HEADER}\nplantswap r w c f old new\n`;
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('plantTableFaults', () => {
    it('accepts a table whose plants all applied', () => {
      // ARRANGE
      const table =
        'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\nr\tw\tc\t0\t1\tRED (FAIL in test)\nr\tw\tc\t0\t0\tSTAYED-GREEN\n';
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('the committed audit folder', () => {
    it.each(auditFiles('planted-reds.sh'))('%s sources the shared helper and defines no helper of its own', (name) => {
      // ARRANGE
      const script = readFileSync(join(auditFolder, name), 'utf8');
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it.each(auditFiles('planted-reds.tsv'))('%s holds no plant whose target is missing', (name) => {
      // ARRANGE
      const table = readFileSync(join(auditFolder, name), 'utf8');
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('plantScriptFaults', () => {
    it.each(['plant', 'swap', 'plantswap', 'edit', 'retired'])('names a script that defines its own %s', (helper) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${helper}() {\n  :\n}\n`;
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual([`defines its own ${helper} helper; source .audit/lib/plant.sh instead`]);
    });

    it('names a script that defines a helper with the function keyword', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nfunction swap() { :; }\n`;
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual(['defines its own swap helper; source .audit/lib/plant.sh instead']);
    });

    it('names a script that neither sources the helper nor enters its own folder', () => {
      // ARRANGE
      const script = '#!/usr/bin/env bash\ncd "$(git rev-parse --show-toplevel)" || exit 9\n';
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual(['does not source .audit/lib/plant.sh', 'does not cd relative to its own location']);
    });
  });

  describe('plantTableFaults', () => {
    it.each(['MISSING-TARGET', 'PLANT-MISSING', 'TARGET-MISSING'])('names a row whose verdict is %s', (verdict) => {
      // ARRANGE
      const table = `rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\nr\tw\tc\t0\t-\t${verdict}\n`;
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual(['row 2 holds a plant whose target is missing']);
    });
  });
});

describe('edge cases', () => {
  describe('plantScriptFaults', () => {
    it('does not mistake a call of a helper for a definition of it', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nplant "$R" 'swap() { is only text }' "$CHECK" 'true'\nplantswap r w c f a b\n`;
      // ACT
      const actual = plantScriptFaults(script);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('plantTableFaults', () => {
    it('does not mistake a plant described as missing for a missing plant', () => {
      // ARRANGE
      const table = 'r\tthe MISSING-TARGET verdict is explained here\tc\t0\t1\tRED\n';
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
