import {useState} from 'preact/hooks';
import {ExampleList} from '../examples/ExampleList.tsx';
import type {Note} from '../embed.ts';
import {examples} from '../examples/index.ts';
import {copyPage} from '../export/download.ts';
import {outside} from '../host.ts';
import {say, selection} from '../state/view.ts';
import {newApp} from '../storage/apps.ts';
import {InfoField, OpenFile} from './appParts.tsx';

function WriteOutside({title, hint, send}: Note) {
  const [note, setNote] = useState('');
  const submit = async () => {
    if (!note.trim()) return;
    try {
      await send({note: note.trim(), selected: [...selection.peek()]});
      setNote('');
      say('Sent');
    } catch (error) {
      say(`Not sent: ${(error as Error).message}`);
    }
  };
  return (
    <>
      <h1>{title}</h1>
      <textarea
        class="note"
        aria-label={title}
        placeholder={hint}
        value={note}
        onInput={(event) => setNote(event.currentTarget.value)}
      />
      <div class="buttons">
        <button type="button" class="icon-ok" disabled={!note.trim()} onClick={submit}>
          send{selection.value.size ? ' with the selection' : ''}
        </button>
      </div>
    </>
  );
}

/** An embedded app is shared and saved already; what is left is getting things in and out. */
export function SharedAppPanel() {
  return (
    <div class="listing">
      <button type="button" class="new icon-doc" onClick={newApp}>
        new
      </button>
      <h1>This App</h1>
      <InfoField name="title" label="title" big />
      <InfoField name="description" label="description" />
      <p class="mm-info">
        Everyone here edits this app together, and it is saved as you go. Undo takes back only your own steps.
      </p>
      <div class="buttons">
        <button type="button" class="icon-export" title="a web page that runs by itself" onClick={copyPage}>
          copy as HTML page
        </button>
        <OpenFile />
      </div>
      {outside.note && <WriteOutside {...outside.note} />}
      <ExampleList examples={examples} hrefOf={(key) => `#example/${key}`} />
    </div>
  );
}
