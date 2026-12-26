import {useEffect} from 'preact/hooks';
import {downloadApp} from '../export/download.ts';
import {openText} from '../model/open.ts';
import {insert} from '../state/commands.ts';
import {doc, isDirty} from '../state/document.ts';
import {say} from '../state/view.ts';
import {currentKey, deleteApp, mayReplace, newApp, saveApp, saveCopy, toKey} from '../storage/apps.ts';
import {
  loadAccount,
  loggedIn,
  login,
  logout,
  openGist,
  ownsGist,
  publicApps,
  saveGist,
} from '../storage/github.ts';
import {readApp, savedApps} from '../storage/savedApps.ts';
import {Examples, InfoField, OpenFile} from './appParts.tsx';

export function AppPanel() {
  useEffect(() => void loadAccount(), [loggedIn.value]);
  const {info} = doc.value;
  const parent = info.parents.at(-1);
  return (
    <>
      <form
        class="controls"
        onSubmit={(event) => {
          event.preventDefault();
          const field = event.currentTarget.elements.namedItem('gist') as HTMLInputElement;
          if (field.value.trim() && mayReplace()) openGist(field.value);
          field.value = '';
        }}
      >
        <input name="gist" type="text" placeholder="load app from gist url" aria-label="gist url" />
        <button class="icon-ok" type="submit">
          load
        </button>
      </form>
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
            save local{isDirty.value ? ' •' : ''}
          </button>
          <button type="button" class="icon-split" title="save a copy under another name" onClick={saveCopy}>
            copy
          </button>
          {loggedIn.value ? (
            <>
              <button type="button" class="icon-globe-1" title="save on gist.github.com" onClick={saveGist}>
                {ownsGist.value ? 'update public' : 'make public'}
              </button>
              <button type="button" class="icon-logout" onClick={logout}>
                logout
              </button>
            </>
          ) : (
            <button
              type="button"
              class="icon-login"
              title="log in to save on gist.github.com"
              onClick={login}
            >
              login
            </button>
          )}
          <OpenFile />
        </div>
        {parent && /^https:/.test(parent) && (
          <p class="permalink">
            public version: <a href={shareLink(parent)}>link to this app</a>{' '}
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

        <h1>Saved Apps</h1>
        {savedApps.value.length === 0 && <p class="mm-info">none yet</p>}
        <ul class="apps">
          {savedApps.value.map(({key, legacy}) => (
            <li key={key}>
              <a
                href={`#local/${encodeURIComponent(key)}`}
                aria-current={currentKey.value === key || undefined}
              >
                {key}
              </a>
              {legacy && (
                <small title="saved by the old version; saving it here again makes an HTML copy"> 2012</small>
              )}
              <button type="button" title="add to this app, as a group" onClick={() => insertAsGroup(key)}>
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
          <ul class="apps">
            {publicApps.value?.map(({id, name, title}) => (
              <li key={id}>
                <a href={`#gist/${id}`} title={title}>
                  {name}
                </a>
              </li>
            )) ?? <li>loading…</li>}
            {publicApps.value?.length === 0 && <li>none yet</li>}
          </ul>
        ) : (
          <p class="mm-info">log in to list your public apps</p>
        )}

        <Examples />
      </div>
    </>
  );
}

const shareLink = (gist: string) => `${location.origin}${location.pathname}#gist/${gist.split('/').at(-1)}`;
async function copyLink(gist: string) {
  try {
    await navigator.clipboard.writeText(shareLink(gist));
    say('Link copied');
  } catch {
    say(shareLink(gist));
  }
}

/** A saved app becomes a collapsed group in this one: the subgraphs of old. */
function insertAsGroup(key: string) {
  const text = readApp(key);
  if (text === null) return;
  const part = openText(text);
  const id = 'inserted';
  const wrap = <T extends {group?: string}>(item: T): T => ({
    ...item,
    group: item.group ?? id,
  });
  insert(
    {
      ...part,
      nodes: part.nodes.map(wrap),
      groups: [
        {id, label: part.info.title || key, collapsed: true, order: 0, ports: []},
        ...part.groups.map(wrap),
      ],
    },
    60,
    60
  );
}
