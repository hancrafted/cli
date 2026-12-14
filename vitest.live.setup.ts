export function setup(): void {
  if (process.env.EVALS_LIVE !== '1') {
    throw new Error(
      'the live lane calls real CLIs and services and spends subscription runs; set EVALS_LIVE=1 to opt in',
    );
  }
}
