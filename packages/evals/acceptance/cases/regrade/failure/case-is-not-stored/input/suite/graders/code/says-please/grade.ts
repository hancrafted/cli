export default (output: string) => {
  const pass = output.includes('please');
  return { pass, score: pass ? 1 : 0, reason: pass ? 'it says please' : 'it does not say please' };
};
