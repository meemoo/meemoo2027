// The image shelf: pictures kept for this visit, to drag onto the canvas.
import {signal} from '@preact/signals';

export interface KeptImage {
  id: number;
  source: HTMLCanvasElement | HTMLImageElement;
}
let count = 0;
export const shelf = signal<KeptImage[]>([]);
export const keepImage = (source: KeptImage['source']) => {
  shelf.value = [{id: ++count, source}, ...shelf.peek()];
};
export const dropKept = (id: number) => (shelf.value = shelf.peek().filter((image) => image.id !== id));
