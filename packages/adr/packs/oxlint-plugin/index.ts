import { pureNoAmbientReads } from './ambient-reads.pure.ts';
import { codeRule } from './code-rule.impure.ts';
import { fileNames } from './file-names.pure.ts';
import { markedBodies } from './marked-bodies.pure.ts';
import { noComments } from './no-comments.impure.ts';
import { pointerTargets } from './pointer-targets.impure.ts';
import { sourceLayout } from './source-layout.pure.ts';
import { testDeterminism } from './test-determinism.pure.ts';
import { threeBlocks } from './three-blocks.impure.ts';
import { typesPlacement } from './types-placement.pure.ts';
import { unitSuffixInFull } from './unit-suffix.pure.ts';

export default {
  meta: { name: 'hancrafted' },
  rules: {
    'no-comments': codeRule(noComments),
    'pointer-targets': codeRule(pointerTargets),
    'unit-suffix-in-full': codeRule(unitSuffixInFull),
    'hmod-source-layout': codeRule(sourceLayout),
    'hmod-file-names': codeRule(fileNames),
    'hmod-types-placement': codeRule(typesPlacement),
    'pure-no-ambient-reads': codeRule(pureNoAmbientReads),
    'test-determinism': codeRule(testDeterminism),
    'suite-three-blocks': codeRule(threeBlocks),
    'test-body-aaa': codeRule(markedBodies),
  },
};
