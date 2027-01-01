const VERDICT = 'Verdict';
const MESSAGE = 'Build a Verdict with verdict() or notGraded() from verdict.pure.ts, never by a type assertion.';

interface TypeNode {
  type: string;
  typeName?: { type: string; name?: string };
}

interface AssertionNode {
  typeAnnotation: TypeNode;
}

interface Context {
  report(report: { node: AssertionNode; message: string }): void;
}

const rule = {
  create(context: Context) {
    return {
      TSAsExpression(node: AssertionNode) {
        const type = node.typeAnnotation;
        if (type.type !== 'TSTypeReference' || type.typeName?.type !== 'Identifier') return;
        if (type.typeName.name === VERDICT) context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default { meta: { name: 'hancrafted-verdict' }, rules: { 'no-verdict-assertion': rule } };
