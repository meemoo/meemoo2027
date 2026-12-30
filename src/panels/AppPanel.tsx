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
          public version:{' '}
          <a href={shareLink(parent)} target="_blank" rel="noreferrer">
            link to this app
          </a>{' '}
          <button
            type="button"
            class="icon-link"
            title="copy the link"
            aria-label="copy the link"
            onClick={() => copyLink(parent)}
          />
          <a
            class="icon-github"
            href={parent}
            target="_blank"
            rel="noreferrer"
            title="the gist"
            aria-label="the gist"
          />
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

const shareLink = (gist: string) => `${shellAddress}${appPrefix}gist/${gist.split('/').at(-1)}`;
async function copyLink(gist: string) {
  try {
    await navigator.clipboard.writeText(shareLink(gist));
    say('Link copied');
  } catch {
    say(shareLink(gist));
  }
}
