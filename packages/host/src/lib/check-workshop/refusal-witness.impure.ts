import type { OpenEyes, RefusalWitness, RowWatch, Span, Workbench } from './check-workshop.types.ts';
import { isOpen, openEyes, showsOwnRefusal, waitFor } from './open-eyes.impure.ts';

const LONGEST_ROW_WAIT_MILLISECONDS = 3000;

async function showsWholeRow({ ports }: Workbench, eyes: OpenEyes, given: { watch: RowWatch; span: Span }) {
  const { watch, span } = given;
  await ports.clock.sleep(Math.max(0, span.to - performance.now()));
  await waitFor(ports, () => watch.isUnbroken(span) || !isOpen(eyes), LONGEST_ROW_WAIT_MILLISECONDS);
  return watch.isUnbroken(span);
}

export function refusalWitness(bench: Workbench): RefusalWitness {
  const { machine } = bench.ports;
  const prefix = machine.randomId();
  const newTag = (): string => `${prefix}-${machine.randomId()}`;
  let current: OpenEyes | undefined;

  function close(): void {
    current?.row.close();
    current?.log.close();
    current = undefined;
  }

  return {
    newTag,
    close,
    showsOwnRefusal: (log, waitMilliseconds) => showsOwnRefusal(bench, log, { tag: newTag(), waitMilliseconds }),
    showsWholeRow: (eyes, watch, span) => showsWholeRow(bench, eyes, { watch, span }),
    async look() {
      if (current !== undefined && isOpen(current)) return { kind: 'clear', ...current };
      close();
      const sight = await openEyes(bench, prefix, newTag);
      if (sight.kind === 'clear') current = sight;
      return sight;
    },
  };
}
