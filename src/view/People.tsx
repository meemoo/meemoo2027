import {others} from '../collab/people.ts';
import {inList, viewport} from '../state/view.ts';

/** Other people's pointers, in canvas positions but always the same size. */
export function Pointers() {
  const {zoom} = viewport.value;
  // They point at places on the canvas
  if (inList.value) return null;
  return (
    <>
      {others.value.map(({frame, name, color, at, visible}) =>
        at && visible ? (
          <div
            key={frame}
            class="person-pointer"
            style={{transform: `translate(${at.x}px, ${at.y}px) scale(${1 / zoom})`, '--person': color}}
          >
            <svg width="14" height="18" viewBox="0 0 14 18">
              <path d="M1 1 L1 14 L4.5 11 L7 17 L9.5 16 L7 10 L12 10 Z" />
            </svg>
            <span>{name}</span>
          </div>
        ) : null
      )}
    </>
  );
}

/** Everyone else who has this open. */
export const Everyone = () =>
  others.value.length ? (
    <div class="everyone" aria-label="also here">
      {others.value.map(({frame, name, color, visible}) => (
        <span
          key={frame}
          class={visible ? '' : 'away'}
          title={visible ? name : `${name}, away`}
          style={{'--person': color}}
        >
          {name}
        </span>
      ))}
    </div>
  ) : null;
