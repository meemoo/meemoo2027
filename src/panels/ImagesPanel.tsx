import {copyImage} from '../../elements/lib/image.js';
import {useEffect, useRef} from 'preact/hooks';
import {dropKept, keepImage, shelf, type KeptImage} from '../storage/images.ts';
import {can} from '../host.ts';
import {ask} from '../shell.ts';
import {dragImage} from '../view/dragImage.ts';
import {press} from '../view/gestures.ts';

export function ImagesPanel() {
  return (
    <div class="listing">
      <h2>Images, until you leave</h2>
      <label class="button icon-camera">
        choose images
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            for (const file of event.currentTarget.files ?? []) {
              const image = new Image();
              image.src = URL.createObjectURL(file);
              keepImage(image);
            }
            event.currentTarget.value = '';
          }}
        />
      </label>
      <div class="image-drop" data-drop="images">
        {shelf.value.length === 0 && (
          <span class="icon-picture" role="img" aria-label="place for images of nodes" />
        )}
        {shelf.value.map((image) => (
          <Kept key={image.id} image={image} />
        ))}
      </div>
      {can.save && (
        <>
          <h2>Public images (Imgur)</h2>
          <button type="button" class="icon-picture" onClick={() => ask('apps', null)}>
            your public images
          </button>
        </>
      )}
    </div>
  );
}

function Kept({image}: {image: KeptImage}) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    image.source.draggable = false;
    host.current!.replaceChildren(image.source);
  }, [image]);
  const publish = () =>
    copyImage(image.source).toBlob((blob: Blob | null) => blob && ask('upload', {image: blob}));
  return (
    <figure>
      <span ref={host} onPointerDown={(event) => press(event, {drag: () => dragImage(image.source)})} />
      <figcaption>
        {can.save && (
          <button type="button" class="icon-globe-1" title="make public on Imgur" onClick={publish}>
            public
          </button>
        )}
        <button
          type="button"
          class="icon-trash"
          aria-label="remove image"
          onClick={() => dropKept(image.id)}
        />
      </figcaption>
    </figure>
  );
}
