import type { ProcessResult } from '@hancrafted/kernel';

const PASSWORD = /^[\x21-\x7e]+$/;

export function passwordIn({ code, stdout }: ProcessResult): string | undefined {
  const text = stdout.trim();
  return code === 0 && PASSWORD.test(text) ? text : undefined;
}
