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
      <path d="M10.2 6.0A1.8 1.8 0 1 1 13.8 6.0A1.6 1.6 0 0 0 16.3 7.4A1.8 1.8 0 1 1 18.1 10.5A1.6 1.6 0 0 0 18.1 13.5A1.8 1.8 0 1 1 16.3 16.6A1.6 1.6 0 0 0 13.8 18.0A1.8 1.8 0 1 1 10.2 18.0A1.6 1.6 0 0 0 7.7 16.6A1.8 1.8 0 1 1 5.9 13.5A1.6 1.6 0 0 0 5.9 10.5A1.8 1.8 0 1 1 7.7 7.4A1.6 1.6 0 0 0 10.2 6.0Z" />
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
        <path d="M39.0 34.4A2.0 2.0 0 1 1 43.0 34.4A1.8 1.8 0 0 0 45.7 36.0A2.0 2.0 0 1 1 47.7 39.4A1.8 1.8 0 0 0 47.7 42.6A2.0 2.0 0 1 1 45.7 46.0A1.8 1.8 0 0 0 43.0 47.6A2.0 2.0 0 1 1 39.0 47.6A1.8 1.8 0 0 0 36.3 46.0A2.0 2.0 0 1 1 34.3 42.6A1.8 1.8 0 0 0 34.3 39.4A2.0 2.0 0 1 1 36.3 36.0A1.8 1.8 0 0 0 39.0 34.4Z" />
      </g>
    </svg>
  </button>
);
