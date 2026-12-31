declare const process: { env: Record<string, string | undefined> };

const { env } = process;

export function setup(): void {
  if (env.HANCRAFTED_LIVE !== '1') {
    throw new Error('the live lane calls paid agents and APIs; set HANCRAFTED_LIVE=1 to opt in');
  }
}
