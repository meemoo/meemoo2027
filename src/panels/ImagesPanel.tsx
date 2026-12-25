import {copyImage} from '../../elements/lib/image.js';
import {useEffect, useRef} from 'preact/hooks';
import {dropKept, keepImage, shelf, type KeptImage} from '../storage/images.ts';
import {deleteImage, publicImages, upload} from '../storage/imgur.ts';
import {dragImage} from '../view/dragImage.ts';
import {press} from '../view/gestures.ts';

export function ImagesPanel() {
  return (
    <div class="listing">
      <h2>Images at hand</h2>
      <p class="mm-info">Kept until you leave. Drag them to the canvas or onto a node.</p>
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
        {shelf.value.length === 0 && <p>drag a node’s image here to keep it</p>}
        {shelf.value.map((image) => (
          <Kept key={image.id} image={image} />
        ))}
      </div>
      <h2>Public images (Imgur)</h2>
      <p class="mm-info">Anyone can see these. “Make public” uploads an image from above.</p>
      <div class="image-list">
        {publicImages.value.map((image) => (
          <figure key={image.id}>
            <img
              src={image.linkThumb}
              alt=""
              crossOrigin="anonymous"
              draggable={false}
              onPointerDown={(event) => {
                const source = event.currentTarget;
                press(event, {drag: () => dragImage(source, image.link)});
              }}
            />
            <figcaption>
              <a class="icon-link" href={image.link} target="_blank" rel="noreferrer" aria-label="open" />
              <button
                type="button"
                class="icon-trash"
                aria-label="delete public image"
                onClick={() => deleteImage(image)}
              />
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function Kept({image}: {image: KeptImage}) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    image.source.draggable = false;
    host.current!.replaceChildren(image.source);
  }, [image]);
  const publish = () => copyImage(image.source).toBlob((blob: Blob | null) => blob && upload(blob));
  return (
    <figure>
      <span ref={host} onPointerDown={(event) => press(event, {drag: () => dragImage(image.source)})} />
      <figcaption>
        <button type="button" class="icon-globe-1" title="make public on Imgur" onClick={publish}>
          public
        </button>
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
