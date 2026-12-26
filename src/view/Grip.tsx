import {select} from '../state/view.ts';

/** In the list: takes a node or group to another place, by finger, mouse or arrow keys. */
export const Grip = ({id, name}: {id: string; name: string}) => (
  <button
    type="button"
    class="grip plain"
    title="drag to reorder, or use the arrow keys"
    aria-label={`move ${name}`}
    onKeyDown={(event) => /^Arrow(Up|Down)$/.test(event.key) && select([id])}
  />
);
