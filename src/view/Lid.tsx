// The app with its lid on: as it looks as a page, in here. The elements are the
// ones that run in the wiring; only what the editor draws around them is gone.
import {useEffect} from 'preact/hooks';
import '../../elements/nodes/mm-viewsource.js';
import {hasScrew, localId, type GroupDoc} from '../model/doc.ts';
import {fillStyle} from '../model/style.ts';
import {makeVariation, setOnLid} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {lookingInto} from '../state/scene.ts';
import {lidOn, path, setLid, within} from '../state/view.ts';
import {stop} from '../util.ts';
import {goInto} from './camera.ts';
import {Hole} from './Screw.tsx';

/** The CSS of every lid that shows: that of closed boxes in the wiring, and with the lid on, of all in it. */
export function LidStyles() {
  const {info, groups} = doc.value;
  // Inside a box nothing around it has a say
  const outside = new Set(path.value.slice(0, -1).map((step) => step.group));
  const rootOf = ({id, kind}: GroupDoc) =>
    kind
      ? `${kind}:not(.entered)`
      : `:is(.canvas.lid mm-group, mm-group.closed, mm-group.closed mm-group, .mm-box:not(.entered) mm-group)#${CSS.escape(localId(id))}`;
  return (
    <>
      {lidOn.value && !within.value && <LidStyle css={info.style} root=".canvas.lid > .world" isPage />}
      {groups.map(
        (group) =>
          group.style &&
          (group.kind || !outside.has(group.id)) && (
            <LidStyle key={group.id} css={group.style} root={rootOf(group)} />
          )
      )}
    </>
  );
}

/**
 * Chrome paints a background color that is changing in a way of its own, and in something that
 * scrolls, as the lid does and a page doesn't, it often stays with the first one. Not if there is
 * an image: so there is one, that nobody sees, for as long as it changes.
 */
function paintChanges(lid: HTMLElement | null) {
  if (!lid) return;
  const color = 'background-color';
  const isChanging = () =>
    lid
      .getAnimations()
      .some((change) => 'transitionProperty' in change && change.transitionProperty === color);
  const paint = ({target, propertyName}: TransitionEvent) => {
    if (target !== lid || propertyName !== color) return;
    if (!isChanging()) lid.style.backgroundImage = '';
    else if (getComputedStyle(lid).backgroundImage === 'none')
      lid.style.backgroundImage = 'linear-gradient(#0000, #0000)';
  };
  const events = ['transitionrun', 'transitionend', 'transitioncancel'] as const;
  for (const event of events) lid.addEventListener(event, paint);
  return () => {
    for (const event of events) lid.removeEventListener(event, paint);
    lid.style.backgroundImage = '';
  };
}

function LidStyle({css, root, isPage = false}: {css: string; root: string; isPage?: boolean}) {
  useEffect(() => {
    if (!css.trim()) return;
    const element = document.createElement('style');
    document.head.append(element);
    const stop = isPage ? paintChanges(document.querySelector<HTMLElement>(root)) : undefined;
    fillStyle(element, css, root, isPage);
    return () => {
      stop?.();
      element.remove();
    };
  }, [css, root, isPage]);
  return null;
}

/** Whether something is on the lid of the box it is in. */
export const OnLid = ({id, lid}: {id: string; lid: boolean}) => (
  <button
    type="button"
    class="on-lid plain"
    aria-pressed={lid}
    aria-label={`${localId(id)} on the lid`}
    title={lid ? 'on the lid: shows in the app' : 'not on the lid: runs out of sight'}
    onPointerDown={stop}
    onClick={() => setOnLid(id, !lid)}
  >
    <svg viewBox="0 0 20 14" aria-hidden="true">
      <path class="top" d="M5 1H19L15 8H1Z" />
      <path class="box" d="M1 8V12H15L19 5V1M15 8V12" />
    </svg>
  </button>
);

/** The screw of an app without one of its own, and of the box someone is in: on the lid, as in
 *  the saved page, so the app's CSS says where. */
export const LidScrew = () => (!within.value && hasScrew(doc.value) ? null : <mm-viewsource />);

/** Where it goes back in. */
export const WindowHole = () =>
  lidOn.value ? null : (
    <Hole class="of-window" label="put the lid on" title="put the lid on (B)" onClick={() => setLid(true)} />
  );

/** The way back out of a box. */
export function Path() {
  if (!path.value.length) return null;
  const steps = [{group: null, via: [], label: doc.value.info.title || 'app'}, ...path.value];
  return (
    <nav class="path" aria-label="boxes around this one">
      {steps.map(({label, ...place}, index) => {
        const isHere = index === steps.length - 1;
        return (
          <span key={index}>
            <button
              type="button"
              class="plain"
              aria-current={isHere ? 'page' : undefined}
              disabled={isHere}
              onClick={() => goInto(place)}
            >
              {label || 'group'}
            </button>
            {!isHere && ' › '}
          </span>
        );
      })}
      {lookingInto.value && (
        <>
          <small>to look at and try</small>
          <button
            type="button"
            class="plain vary"
            title="your own version of it, in place of this one"
            onClick={makeVariation}
          >
            make variation
          </button>
        </>
      )}
    </nav>
  );
}
