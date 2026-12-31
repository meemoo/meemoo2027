import {downloadApp} from '../export/download.ts';
import {appPrefix} from '../origins.ts';
import {ask, shellAddress} from '../shell.ts';
import {doc, isDirty} from '../state/document.ts';
import {hasDrafts} from '../state/drafts.ts';
import {say} from '../state/view.ts';
import {newApp, publishApp, saveApp, toKey} from '../storage/apps.ts';
import {InfoField, OpenFile} from './appParts.tsx';

/** The open app. The others are listed by the shell, out of reach of this one's code. */
export function AppPanel() {
  const parent = doc.value.info.parents.at(-1);
  return (
    <div class="listing">
      <button type="button" class="new icon-doc" onClick={newApp}>
        new
      </button>
      <h1>Current App</h1>
      <InfoField name="url" label="name" placeholder="name, used in the address" big transform={toKey} />
      <InfoField name="title" label="title" />
      <InfoField name="description" label="description" />
      <div class="buttons">
        <button
          type="button"
          class="icon-export"
          title="a web page that runs by itself, and opens here again"
          onClick={downloadApp}
        >
          save as HTML
        </button>
        <button type="button" class="icon-install" title="keep in this browser" onClick={() => saveApp()}>
          save local{isDirty.value || hasDrafts.value ? ' •' : ''}
        </button>
        <button
          type="button"
          class="icon-split"
          title="save a copy under another name"
          onClick={() => saveApp(true)}
        >
          copy
        </button>
        <button type="button" class="icon-globe-1" title="save on gist.github.com" onClick={publishApp}>
          make public
        </button>
      </div>
      {parent && /^https:/.test(parent) && (
        <p class="permalink">
          <a href={shareLink(parent)} target="_blank" rel="noreferrer">
            latest public version
          </a>{' '}
          <button
            type="button"
            class="icon-link"
            title="copy the link"
            aria-label="copy the link"
            onClick={() => copyLink(parent)}
          />
          {isGist(parent) && (
            <a
              class="icon-github"
              href={parent}
              target="_blank"
              rel="noreferrer"
              title="the gist"
              aria-label="the gist"
            />
          )}
        </p>
      )}
      <h1>Open Another</h1>
      <div class="buttons">
        <button type="button" class="icon-folder-open" onClick={() => ask('apps', null)}>
          your apps and examples
        </button>
        <OpenFile />
      </div>
    </div>
  );
}

const isGist = (parent: string) => parent.startsWith('https://gist.github.com/');
/** A page is its own address; a gist is read here. */
const shareLink = (parent: string) =>
  isGist(parent) ? `${shellAddress}${appPrefix}gist/${parent.split('/').at(-1)}` : parent;
async function copyLink(parent: string) {
  try {
    await navigator.clipboard.writeText(shareLink(parent));
    say('Link copied');
  } catch {
    say(shareLink(parent));
  }
}
