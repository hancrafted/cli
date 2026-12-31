const SHARD = /^(?<index>\d+)\/(?<total>[1-9]\d*)$/;

export function shardFrom({ CI, CI_SHARD }: Readonly<Record<string, string | undefined>>): { shard?: string } {
  if (CI !== 'true' || CI_SHARD === undefined) return {};
  const { index, total } = SHARD.exec(CI_SHARD)?.groups ?? {};
  if (index === undefined || Number(index) >= Number(total))
    throw new Error(`CI_SHARD must be the zero-based <job index>/<number of jobs>, but it is '${CI_SHARD}'`);
  return { shard: `${Number(index) + 1}/${total}` };
}
