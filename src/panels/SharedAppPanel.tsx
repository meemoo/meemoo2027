import {useState} from 'preact/hooks';
import {ExampleList} from '../examples/ExampleList.tsx';
import {examples} from '../examples/index.ts';
import {copyPage} from '../export/download.ts';
import {say, selection} from '../state/view.ts';
import {newApp} from '../storage/apps.ts';
import {InfoField, OpenFile} from './appParts.tsx';

/** In a widget everything is shared and saved already; what is left is getting things in and out. */
export function SharedAppPanel() {
  const [note, setNote] = useState('');
  const ask = async () => {
    if (!note.trim()) return;
    try {
      await pi.send({note: note.trim(), selected: [...selection.peek()]});
      setNote('');
      say('Sent to the agent');
    } catch (error) {
      say(`Not sent: ${(error as Error).message}`);
    }
  };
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
      <h1>Ask the Agent</h1>
      <textarea
        class="note"
        aria-label="ask the agent"
        placeholder="Add a slider for the speed…"
        value={note}
        onInput={(event) => setNote(event.currentTarget.value)}
      />
      <div class="buttons">
        <button type="button" class="icon-ok" disabled={!note.trim()} onClick={ask}>
          send{selection.value.size ? ' with the selection' : ''}
        </button>
      </div>
      <ExampleList examples={examples} />
    </div>
  );
}
