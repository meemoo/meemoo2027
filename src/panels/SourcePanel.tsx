import {computed} from '@preact/signals';
import {useEffect, useState} from 'preact/hooks';
import {downloadApp, downloadElement, previewApp} from '../export/download.ts';
import {can} from '../host.ts';
import type {GroupDoc} from '../model/doc.ts';
import {fork} from '../model/edits.ts';
import {toHtml} from '../model/html.ts';
import {openText} from '../model/open.ts';
import {apply, diff} from '../model/patch.ts';
import {fileOf, type Sources} from '../model/sources.ts';
import {infoOf} from '../runtime/library.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {clearProblem, isOwn, loadOwn, problems, report, type Problem} from '../runtime/own.ts';
import {addSource, setStyle} from '../state/commands.ts';
import {doc, edit, isRefused} from '../state/document.ts';
import {builtInBox, groupById, nodeById} from '../state/scene.ts';
import {lidOn, openCode, openFile, say, select, setLid, styleFile} from '../state/view.ts';
import {CodeEditor} from './CodeEditor.tsx';

const appSource = computed(() => toHtml(doc.value));
const builtInsInUse = computed(() =>
  [...new Set(doc.value.nodes.map((node) => node.tag))]
    .filter((tag) => !isOwn(tag) && hasFile(fileOf(tag)))
    .sort()
);

/** The files of an app: its HTML, its style, its own nodes, and the built-in ones it uses. */
export function SourcePanel() {
  const {tag, node} = openFile.value;
  const styled = tag === styleFile && node ? groupById.value.get(node) : undefined;
  // The node may be gone, by undo or by someone else
  const shown = tag && (isOwn(tag) || hasFile(fileOf(tag))) ? tag : null;
  return (
    <>
      <div class="controls">
        <select
          class="files"
          aria-label="file"
          value={tag === styleFile ? [tag, styled?.id].filter(Boolean).join(' ') : (shown ?? '')}
          onChange={(event) => {
            const [tag, node] = event.currentTarget.value.split(' ');
            openFile.value = {tag: tag || null, node};
          }}
        >
          <option value="">the app (HTML)</option>
          <optgroup label="lids: how it looks">
            <option value={styleFile}>the app ({styleFile})</option>
            {doc.value.groups.map(({id, label, kind}) => (
              <option key={id} value={`${styleFile} ${id}`}>
                {kind ? `<${kind}>` : label || id} ({styleFile})
              </option>
            ))}
          </optgroup>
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
      {tag === styleFile ? (
        <StyleFile key={styled?.id} group={styled} />
      ) : shown ? (
        <NodeFile key={shown} tag={shown} />
      ) : (
        <AppFile />
      )}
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
      // As a patch, so that the elements of other nodes stay where they are
      edit((current) => apply(current, diff(current, next)), '', true);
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
        <RunAsPage />
        {can.download && (
          <button type="button" class="icon-export" onClick={downloadApp}>
            save as HTML
          </button>
        )}
      </div>
    </>
  );
}

const RunAsPage = () =>
  can.popUp ? (
    <button type="button" class="icon-popup" title="run the saved page in a new tab" onClick={previewApp}>
      run as page
    </button>
  ) : null;

/** The CSS of a lid: the app's, or that of a group in it. */
function StyleFile({group}: {group?: GroupDoc}) {
  const saved = () => (group ? (groupById.peek().get(group.id)?.style ?? '') : doc.peek().info.style);
  const style = group ? (group.style ?? '') : doc.value.info.style;
  const [draft, setDraft] = useState<string | null>(null);
  const applyDraft = () => {
    if (draft === null) return;
    setStyle(draft, group?.id);
    setDraft(null);
  };
  const example = doc.value.nodes.find((node) => node.lid && node.group === group?.id);
  return (
    <>
      <p class="mm-info">
        {group ? (
          <>
            How the lid of {group.kind ? `every <${group.kind}>` : `“${group.label || 'group'}”`} looks, and
            nothing outside it. The box itself is <code>:scope</code>.
          </>
        ) : (
          'How the app looks with its lid on, and as a page.'
        )}{' '}
        Nodes go by their id, <code>#{example?.id ?? 'circle'}</code>, or their kind,{' '}
        <code>{example?.tag ?? 'mm-image-circle'}</code>.
      </p>
      <CodeEditor
        name={`${styleFile} ${group?.id ?? ''}`}
        language="css"
        value={draft ?? style}
        onChange={(value) => setDraft(value === saved() ? null : value)}
        onApply={applyDraft}
      />
      <div class="controls">
        <button
          type="button"
          class="icon-ok"
          disabled={draft === null}
          title="Ctrl/⌘ Enter"
          onClick={applyDraft}
        >
          apply changes
        </button>
        <button type="button" class="icon-cw" disabled={draft === null} onClick={() => setDraft(null)}>
          revert
        </button>
        {!lidOn.value && (
          <button type="button" class="icon-window" onClick={() => setLid(true)}>
            show the lid
          </button>
        )}
        {group?.kind && can.download ? (
          <button
            type="button"
            class="icon-export"
            title={`a module that makes <${group.kind}> an element in any page`}
            onClick={() => downloadElement(group.kind!)}
          >
            save {group.kind}.js
          </button>
        ) : (
          <RunAsPage />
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

  /** Tries the code first: a version that doesn't load never gets into the app. */
  const attempt = async (sources: Sources, name: string) => {
    try {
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
    if (isRefused()) return;
    const from = openFile.peek().node;
    const node = (from && nodeById.peek().get(from)) || doc.peek().nodes.find((item) => item.tag === tag);
    if (node?.tag !== tag) return say('Add this node to the app first');
    const made = fork(doc.peek(), node.id, draft);
    if (!(await attempt(made.doc.sources, made.tag))) return;
    edit((current) => fork(current, node.id, draft).doc, '', true);
    say(`“${node.id}” is now your own kind of node, ${made.tag}. The others stay as they were.`);
    select([node.id]);
    openCode(doc.peek().nodes.find((item) => item.id === node.id)!.tag, node.id);
  };

  const problem = failure ?? (own ? problems.value[tag] : undefined);
  // A box is changed by its wiring
  const isBox = !own && Boolean(builtInBox(tag));
  return (
    <>
      {text !== '' && (
        <CodeEditor
          name={tag}
          language="js"
          value={text}
          problem={problem}
          onChange={(value) => setDraft(value === saved ? null : value)}
          onApply={() => isBox || applyDraft()}
        />
      )}
      {problem && (
        <p class="code-problem" role="alert">
          {problem.line ? `Line ${problem.line}: ` : ''}
          {problem.message}
        </p>
      )}
      {isBox ? (
        <p class="mm-info">
          This one is a box: take its lid off to see it wired, and to make your own of it.
        </p>
      ) : (
        <div class="controls">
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
      )}
    </>
  );
}
