export function gradingLine() {
  let last: Promise<void> = Promise.resolve();
  let failure: { readonly error: unknown } | undefined;
  const refuse = (): void => {
    if (failure !== undefined) throw failure.error;
  };
  return {
    refuse,
    add(work: () => Promise<void>): void {
      last = last.then(async () => {
        if (failure !== undefined) return;
        try {
          await work();
        } catch (error) {
          failure = { error };
        }
      });
    },
    async end(): Promise<void> {
      await last;
      refuse();
    },
  };
}
