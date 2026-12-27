// One screw, a Torx, holds every lid. With the lid off there is the corner of
// the box, and an empty hole.
import {classes, stop} from '../util.ts';

interface Props {
  label: string;
  onClick(): void;
  class?: string;
}

/** The mark beside it says what is under the lid. */
export const Screw = ({
  label,
  title,
  inside,
  onClick,
  ...props
}: Props & {title?: string; inside: 'wiring' | 'code'}) => (
  <button
    type="button"
    class={classes('screw plain', props.class)}
    title={title ?? `take the lid off: ${inside} inside`}
    aria-label={label}
    onPointerDown={stop}
    onClick={onClick}
  >
    {inside === 'wiring' ? (
      <svg viewBox="0 0 30 18" width="24" height="15" aria-hidden="true">
        <path d="M7 4C16 4 14 14 23 14" />
        <circle cx="4" cy="4" r="3" />
        <circle cx="26" cy="14" r="3" />
      </svg>
    ) : (
      <code aria-hidden="true">{'{ }'}</code>
    )}
    <svg class="head" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="11" />
      <path d="M10.4 5.2A1.9 1.9 0 0 1 13.6 5.2A2.9 2.9 0 0 0 17.1 7.2A1.9 1.9 0 0 1 18.7 10.0A2.9 2.9 0 0 0 18.7 14.0A1.9 1.9 0 0 1 17.1 16.8A2.9 2.9 0 0 0 13.6 18.8A1.9 1.9 0 0 1 10.4 18.8A2.9 2.9 0 0 0 6.9 16.8A1.9 1.9 0 0 1 5.3 14.0A2.9 2.9 0 0 0 5.3 10.0A1.9 1.9 0 0 1 6.9 7.2A2.9 2.9 0 0 0 10.4 5.2Z" />
    </svg>
  </button>
);

/** Pointing at the hole shows the screw that goes back in. */
export const Hole = ({label, title = 'put the lid on', onClick, ...props}: Props & {title?: string}) => (
  <button
    type="button"
    class={classes('screw-hole plain', props.class)}
    title={title}
    aria-label={label}
    onPointerDown={stop}
    onClick={onClick}
  >
    <svg viewBox="0 0 62 62" aria-hidden="true">
      <path class="corner" d="M0 62C14 61 17 55 18 44A23 23 0 0 1 44 18C55 17 61 14 62 0V62Z" />
      <circle class="bore" cx="41" cy="41" r="10" />
      <path class="bore-light" d="M41 31A10 10 0 0 1 41 51Z" />
      <g class="back">
        <circle cx="41" cy="41" r="12" />
        <path d="M39.3 33.6A2.1 2.1 0 0 1 42.7 33.6A3.2 3.2 0 0 0 46.6 35.8A2.1 2.1 0 0 1 48.3 38.8A3.2 3.2 0 0 0 48.3 43.2A2.1 2.1 0 0 1 46.6 46.2A3.2 3.2 0 0 0 42.7 48.4A2.1 2.1 0 0 1 39.3 48.4A3.2 3.2 0 0 0 35.4 46.2A2.1 2.1 0 0 1 33.7 43.2A3.2 3.2 0 0 0 33.7 38.8A2.1 2.1 0 0 1 35.4 35.8A3.2 3.2 0 0 0 39.3 33.6Z" />
      </g>
    </svg>
  </button>
);
