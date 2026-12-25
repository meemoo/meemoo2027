import {computed} from '@preact/signals';
import {useEffect, useState} from 'preact/hooks';
import {downloadApp, previewApp} from '../export/download.ts';
import {isWidget} from '../host.ts';
import {fork} from '../model/edits.ts';
import {toHtml} from '../model/html.ts';
import {openText} from '../model/open.ts';
import {apply, diff} from '../model/patch.ts';
import {fileOf, neededSources, type Sources} from '../model/sources.ts';
import {infoOf} from '../runtime/library.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {clearProblem, isOwn, loadOwn, problems, report, type Problem} from '../runtime/own.ts';
import {isTrusted, trustNode, trustText} from '../runtime/trust.ts';
import {addSource} from '../state/commands.ts';
import {doc, edit, nodeById} from '../state/document.ts';
import {openCode, openFile, say, select} from '../state/view.ts';
import {CodeEditor} from './CodeEditor.tsx';

const appSource = computed(() => toHtml(doc.value));
const builtInsInUse = computed(() =>
  [...new Set(doc.value.nodes.map((node) => node.tag))]
    .filter((tag) => !isOwn(tag) && hasFile(fileOf(tag)))
    .sort()
);

/** The files of an app: its HTML, its own nodes, and the built-in ones it uses. */
export function SourcePanel() {
  const {tag} = openFile.value;
  // The node may be gone, by undo or by someone else
  const shown = tag && (isOwn(tag) || hasFile(fileOf(tag))) ? tag : null;
  return (
    <>
      <div class="controls">
        <select
          class="files"
          aria-label="file"
          value={shown ?? ''}
          onChange={(event) => (openFile.value = {tag: event.currentTarget.value || null})}
        >
          <option value="">the app (HTML)</option>
          {Object.keys(doc.value.sources).length > 0 && (
            <optgroup label="your own nodes">
              {Object.keys(doc.value.sources).map((name) => (
                <option key={name} value={name}>
                  {name}.js
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="built-in nodes, to read or make your own">
            {[...new Set([...builtInsInUse.value, ...(shown && !isOwn(shown) ? [shown] : [])])].map(
              (name) => (
                <option key={name} value={name}>
                  {infoOf(name).title} ({name}.js)
                </option>
              )
            )}
          </optgroup>
        </select>
      </div>
      {shown ? <NodeFile key={shown} tag={shown} /> : <AppFile />}
    </>
  );
}

function AppFile() {
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const applyText = () => {
    if (text === null) return;
    try {
      const next = openText(text);
      // What changed was typed here, so it may run
      const {sources} = doc.peek();
      trustText(
        ...Object.keys(next.sources)
          .filter((tag) => next.sources[tag] !== sources[tag])
          .map((tag) => next.sources[tag])
      );
      // As a patch, so that the elements of other nodes stay where they are
      edit((current) => apply(current, diff(current, next)));
      setText(null);
      setProblem('');
      say('Applied');
    } catch (error) {
      setProblem((error as Error).message);
    }
  };
  return (
    <>
      <CodeEditor
        name="app"
        language="html"
        value={text ?? appSource.value}
        onChange={(value) => setText(value === appSource.peek() ? null : value)}
        onApply={applyText}
      />
      {problem && <p class="code-problem">{problem}</p>}
      <div class="controls">
        <button
          type="button"
          class="icon-ok"
          disabled={text === null}
          title="Ctrl/⌘ Enter"
          onClick={applyText}
        >
          apply changes
        </button>
        <button type="button" class="icon-cw" disabled={text === null} onClick={() => setText(null)}>
          revert
        </button>
        {!isWidget && (
          <>
            <button
              type="button"
              class="icon-popup"
              title="run the saved page in a new tab"
              onClick={previewApp}
            >
              run as page
            </button>
            <button type="button" class="icon-export" onClick={downloadApp}>
              save as HTML
            </button>
          </>
        )}
      </div>
    </>
  );
}

function NodeFile({tag}: {tag: string}) {
  const own = isOwn(tag);
  const [builtIn, setBuiltIn] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [failure, setFailure] = useState<Problem>();
  useEffect(() => {
    if (!own) readFile(fileOf(tag)).then(setBuiltIn);
  }, [tag, own]);
  const saved = own ? doc.value.sources[tag] : builtIn;
  const text = draft ?? saved;
  const waits = own && !isTrusted(doc.value.sources, tag);

  /** Tries the code first: a version that doesn't load never gets into the app. */
  const attempt = async (sources: Sources, name: string) => {
    trustText(sources[name]);
    try {
      const waiting = neededSources(sources, [name]).find((other) => !isTrusted(sources, other));
      if (waiting) throw new Error(`It imports ${waiting}, which you have not agreed to run yet`);
      await loadOwn(sources, name);
      setFailure(undefined);
      return true;
    } catch (error) {
      report(name, error);
      setFailure(problems.peek()[name]);
      clearProblem(name);
      return false;
    }
  };

  const applyDraft = async () => {
    if (draft === null) return;
    if (own) {
      const sources = {...doc.peek().sources, [tag]: draft};
      if (!(await attempt(sources, tag))) return;
      clearProblem(tag);
      addSource(tag, draft);
      setDraft(null);
      return;
    }
    // A built-in node: this one becomes a kind of its own
    const from = openFile.peek().node;
    const node = (from && nodeById.peek().get(from)) || doc.peek().nodes.find((item) => item.tag === tag);
    if (node?.tag !== tag) return say('Add this node to the app first');
    const made = fork(doc.peek(), node.id, draft);
    if (!(await attempt(made.doc.sources, made.tag))) return;
    edit((current) => fork(current, node.id, draft).doc);
    say(`“${node.id}” is now your own kind of node, ${made.tag}. The others stay as they were.`);
    select([node.id]);
    openCode(doc.peek().nodes.find((item) => item.id === node.id)!.tag, node.id);
  };

  const problem = failure ?? (own ? problems.value[tag] : undefined);
  return (
    <>
      {text !== '' && (
        <CodeEditor
          name={tag}
          language="js"
          value={text}
          problem={problem}
          onChange={(value) => setDraft(value === saved ? null : value)}
          onApply={applyDraft}
        />
      )}
      {problem && (
        <p class="code-problem" role="alert">
          {problem.line ? `Line ${problem.line}: ` : ''}
          {problem.message}
        </p>
      )}
      <div class="controls">
        {waits && (
          <button type="button" class="icon-ok" onClick={() => trustNode(doc.peek().sources, tag)}>
            run this code
          </button>
        )}
        <button
          type="button"
          class="icon-ok"
          disabled={draft === null}
          title="Ctrl/⌘ Enter"
          onClick={applyDraft}
        >
          {own ? 'apply changes' : 'make it my own'}
        </button>
        <button
          type="button"
          class="icon-cw"
          disabled={draft === null}
          onClick={() => {
            setDraft(null);
            setFailure(undefined);
          }}
        >
          revert
        </button>
      </div>
    </>
  );
}
