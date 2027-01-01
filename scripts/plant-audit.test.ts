import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { plantScriptFaults, plantTableFaults } from './plant-audit.ts';

const auditFolder = resolve(import.meta.dirname, '..', '.audit');
const SOURCING_HEADER = [
  'AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
  'cd "$AUDIT_DIR/.." || exit 9',
  '. "$AUDIT_DIR/lib/plant.sh"',
].join('\n');
const PLANT_SCRIPT = 'u9-planted-reds.sh';
const auditFiles = (suffix: string): string[] =>
  readdirSync(auditFolder, { recursive: true, encoding: 'utf8' }).filter(
    (name) => name.endsWith(suffix) && !name.startsWith('lib/'),
  );

describe('success cases', () => {
  describe('plantScriptFaults', () => {
    it('accepts a script that sources the shared helper and enters its own folder', () => {
      // ARRANGE
      const script = `#!/usr/bin/env bash\n${SOURCING_HEADER}\nplantswap r w c f old new\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a plant script whose own functions run checks but edit no file', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nrevert() {\n  git checkout -q -- packages\n}\nrepro_x() { node packages/cli/src/main.ts adr check; }\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('leaves alone a script that neither sources the helper nor defines a helper of its name', () => {
      // ARRANGE
      const script =
        '#!/usr/bin/env bash\ncd "$(git rev-parse --show-toplevel)" || exit 9\nreplace_counted() {\n  python3 -c "x"\n}\n';
      // ACT
      const actual = plantScriptFaults('u9-move.sh', script);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('plantTableFaults', () => {
    it('accepts a table whose plants all applied and reverted', () => {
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
    it('holds no script that defines, overrides or unsets a plant helper', () => {
      // ARRANGE
      const scripts = auditFiles('.sh');
      // ACT
      const faults = scripts.flatMap((name) =>
        plantScriptFaults(basename(name), readFileSync(join(auditFolder, name), 'utf8')).map(
          (fault) => `${name}: ${fault}`,
        ),
      );
      // ASSERT
      expect(faults).toEqual([]);
    });

    it('holds no table with a plant whose target is missing or whose revert leaked', () => {
      // ARRANGE
      const tables = auditFiles('planted-reds.tsv');
      // ACT
      const faults = tables.flatMap((name) =>
        plantTableFaults(readFileSync(join(auditFolder, name), 'utf8')).map((fault) => `${name}: ${fault}`),
      );
      // ASSERT
      expect(faults).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('plantScriptFaults', () => {
    it.each(['plant', 'swap', 'plantswap', 'edit', 'retired'])('names a script that defines its own %s', (helper) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${helper}() {\n  :\n}\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([`defines its own ${helper} helper; source .audit/lib/plant.sh instead`]);
    });

    it('names a script that defines a helper with the function keyword', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nfunction swap() { :; }\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual(['defines its own swap helper; source .audit/lib/plant.sh instead']);
    });

    it.each([
      ['plant_applied() { bash -c "$1"; return 0; }', 'overrides plant_applied from .audit/lib/plant.sh'],
      ['plant_verdict() { printf RED; }', 'overrides plant_verdict from .audit/lib/plant.sh'],
      ['function plant_restore { :; }', 'overrides plant_restore from .audit/lib/plant.sh'],
    ])('names a script that overrides a library function: %s', (definition, fault) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${definition}\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([fault]);
    });

    it.each([
      ['myswap() {\n python3 - "$@"\n}', 'myswap'],
      ['retarget() { sed -i \'\' "s/$2/$3/" "$1"; }', 'retarget'],
      ['rewrite() {\n  perl -pi -e "s/a/b/" "$1"\n}', 'rewrite'],
      ["json() { node -e \"require('fs').writeFileSync('$1', '{}')\"; }", 'json'],
    ])('names a plant script that edits files in its own helper: %s', (definition, name) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${definition}\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([`defines ${name}, which edits files itself; plant through plant or plantswap instead`]);
    });

    it.each(['unset -f plant', 'unset -fv plant_row', 'true; unset -f swap'])('names a script that runs %s', (line) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${line}\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([`unsets a function with unset -f: ${line}`]);
    });

    it.each([
      ["alias swap='sed -i'", 'swap'],
      ['alias quick=plantswap', 'quick'],
    ])('names a script that defines an alias: %s', (line, alias) => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\n${line}\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([`defines the alias ${alias}; call the helpers of .audit/lib/plant.sh by name`]);
    });

    it('names a planted-reds script that neither sources the helper nor enters its own folder', () => {
      // ARRANGE
      const script = '#!/usr/bin/env bash\ncd "$(git rev-parse --show-toplevel)" || exit 9\n';
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual(['does not source .audit/lib/plant.sh', 'does not cd relative to its own location']);
    });

    it('names a script of any name that defines a plant helper without the library', () => {
      // ARRANGE
      const script = '#!/usr/bin/env bash\nplant() {\n  :\n}\n';
      // ACT
      const actual = plantScriptFaults('u9-equivalence.sh', script);
      // ASSERT
      expect(actual).toEqual([
        'defines its own plant helper; source .audit/lib/plant.sh instead',
        'does not source .audit/lib/plant.sh',
        'does not cd relative to its own location',
      ]);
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

    it('names a row whose revert leaked', () => {
      // ARRANGE
      const table = 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\nr\tw\tc\t0\t1\tLEAKED\n';
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual(['row 2 holds a plant whose revert left the tree dirty']);
    });
  });
});

describe('edge cases', () => {
  describe('plantScriptFaults', () => {
    it('does not mistake a call of a helper for a definition of it', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nplant "$R" 'swap() { is only text }' "$CHECK" 'true'\nplantswap r w c f a b\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('does not mistake an inline python plant command for a helper that edits files', () => {
      // ARRANGE
      const script = `${SOURCING_HEADER}\nDROP="python3 -c 'open(p, \\"w\\")'"\nplant r w c "$DROP"\n`;
      // ACT
      const actual = plantScriptFaults(PLANT_SCRIPT, script);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('plantTableFaults', () => {
    it('does not mistake a plant described as missing or leaked for such a plant', () => {
      // ARRANGE
      const table = 'r\tthe MISSING-TARGET and LEAKED verdicts are explained here\tc\t0\t1\tRED\n';
      // ACT
      const actual = plantTableFaults(table);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
