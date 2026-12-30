// Someone's own apps, images and login. The frame can ask to open this, but not
// see what is in it.
import {signal} from '@preact/signals';
import {useEffect, useRef} from 'preact/hooks';
import {examples} from '../examples/index.ts';
import {ExampleList} from '../examples/ExampleList.tsx';
import {addressOf} from './address.ts';
import {deleteApp, isCurrent, mayReplace} from './apps.ts';
import {focusApp, tell} from './frame.ts';
import {loadAccount, loggedIn, login, logout, openGist, publicApps} from './github.ts';
import {deleteImage, publicImages} from './imgur.ts';
import {follow} from './router.ts';
import {readApp, savedApps} from './savedApps.ts';

export const isOpen = signal(false);
const close = () => (isOpen.value = false);

export function Dialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isOpen.value) ref.current!.showModal();
    else if (ref.current!.open) ref.current!.close();
  }, [isOpen.value]);
  useEffect(() => void loadAccount(), [loggedIn.value]);
  return (
    <dialog
      ref={ref}
      class="menu shell"
      aria-label="your apps"
      onClose={() => {
        close();
        focusApp();
      }}
      // The backdrop is part of the dialog
      onClick={(event) => {
        const target = event.target as Element;
        if (target === ref.current || target.closest('.apps a')) close();
        follow(event);
      }}
    >
      {isOpen.value && <Content />}
    </dialog>
  );
}

const Content = () => (
  <div class="shell-content">
    <form
      class="controls"
      onSubmit={(event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem('gist') as HTMLInputElement;
        if (!field.value.trim() || !mayReplace()) return;
        openGist(field.value);
        close();
      }}
    >
      <input name="gist" type="text" placeholder="load app from gist url" aria-label="gist url" />
      <button class="icon-ok" type="submit">
        load
      </button>
      <button type="button" class="icon-cancel" title="close" aria-label="close" onClick={close} />
    </form>
    <div class="listing">
      <h1>Saved Apps</h1>
      {savedApps.value.length === 0 && <p class="mm-info">none yet</p>}
      <ul class="apps">
        {savedApps.value.map(({key, legacy}) => (
          <li key={key}>
            <a
              href={addressOf(`local/${encodeURIComponent(key)}`)}
              aria-current={isCurrent(key) || undefined}
            >
              {key}
            </a>
            {legacy && (
              <small title="saved by the old version; saving it here again makes an HTML copy"> 2012</small>
            )}
            <button
              type="button"
              title="add to the open app, as a group"
              onClick={() => {
                tell({insert: readApp(key) ?? '', name: key});
                close();
              }}
            >
              insert
            </button>
            <button
              type="button"
              class="icon-trash"
              title="delete"
              aria-label={`delete ${key}`}
              onClick={() => deleteApp(key)}
            />
          </li>
        ))}
      </ul>

      <h1>Public Apps</h1>
      {loggedIn.value ? (
        <>
          <ul class="apps">
            {publicApps.value?.map(({id, name, title}) => (
              <li key={id}>
                <a href={addressOf(`gist/${id}`)} title={title}>
                  {name}
                </a>
              </li>
            )) ?? <li>loading…</li>}
            {publicApps.value?.length === 0 && <li>none yet</li>}
          </ul>
          <button type="button" class="icon-logout" onClick={logout}>
            logout
          </button>
        </>
      ) : (
        <p>
          <button type="button" class="icon-login" title="to save on gist.github.com" onClick={login}>
            login
          </button>
        </p>
      )}

      <ExampleList examples={examples} hrefOf={(key) => addressOf(`example/${key}`)} />

      <h1>Public Images (Imgur)</h1>
      {publicImages.value.length === 0 && <p class="mm-info">none yet</p>}
      <div class="image-list">
        {publicImages.value.map((image) => (
          <figure key={image.id}>
            <img src={image.linkThumb} alt="" crossOrigin="anonymous" />
            <figcaption>
              <button
                type="button"
                class="icon-plus"
                aria-label="add to the app"
                onClick={() => {
                  tell({image: image.link});
                  close();
                }}
              />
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
  </div>
);
