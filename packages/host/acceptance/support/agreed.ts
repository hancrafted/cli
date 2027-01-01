import type { World } from './adapters.ts';

export interface Agreed {
  readonly title: string;
  readonly answer: (world: World) => unknown;
  readonly expected: unknown;
}

export const text = (contents: string) => ({ kind: 'text', text: contents });

export const belowRoot = ({ root }: World, path: string | undefined): string | undefined =>
  path?.replace(`${root}/`, '');

export const throughALinkedFolder = (answer: Agreed['answer']): Agreed['answer'] => {
  return (world) => {
    world.ports.fs.link('folder', world.at('linked'));
    return answer(world);
  };
};
