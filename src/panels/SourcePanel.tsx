import {computed} from '@preact/signals';
import type {ComponentChildren} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {downloadApp, downloadElement, previewApp} from '../export/download.ts';
import {can} from '../host.ts';
import {isOwnTag} from '../model/allowed.ts';
import {localId} from '../model/doc.ts';
import {fork} from '../model/edits.ts';
import {toHtml} from '../model/html.ts';
import {openText} from '../model/open.ts';
import {apply, diff, rebase} from '../model/patch.ts';
import {fileOf, type Sources} from '../model/sources.ts';
import {infoOf} from '../runtime/library.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {clearProblem, isOwn, loadOwn, problems, report, type Problem} from '../runtime/own.ts';
import {addSource, setStyle} from '../state/commands.ts';
import {doc, edit, isRefused} from '../state/document.ts';
import {applied, drafts, dropDraft, fileOfKey, keyOf, type} from '../state/drafts.ts';
import {builtInBox, groupById, nodeById} from '../state/scene.ts';
import {lidOn, openCode, openFile, say, select, selection, setLid, styleFile} from '../state/view.ts';
import {CodeEditor} from './CodeEditor.tsx';

const appSource = computed(() => toHtml(doc.value));
const builtInsInUse = computed(() =>
  [...new Set(doc.value.nodes.map((node) => node.tag))]
    .filter((tag) => !isOwn(tag) && hasFile(fileOf(tag)))
    .sort()
);

/** A file in the menu. The dot says that something typed waits in it. */
const Entry = ({file, name}: {file: string; name: string}) => (
  <option value={file}>{drafts.value[file] ? `${name} •` : name}</option>
);

/** A waiting file that is not one of the app: a built-in node for one node, or what it was about is gone. */
function nameOf(key: string): string {
  const {tag, node} = fileOfKey(key);
  if (tag === styleFile) return `“${node}”, which is gone (${tag})`;
  if (!node) return `${tag}.js, which is gone`;
  const gone = nodeById.value.has(node) ? '' : ', which is gone';
  return `${infoOf(tag!).title} (${tag}.js) for “${localId(node)}”${gone}`;
}

/** The files of an app: its HTML, its style, its own nodes, and the built-in ones it uses. */
export function SourcePanel() {
  const {tag} = openFile.value;
  const isBuiltIn = Boolean(tag && !isOwn(tag) && hasFile(fileOf(tag)));
  const {groups, sources} = doc.value;
  const builtIns = [...new Set([...builtInsInUse.value, ...(isBuiltIn ? [tag!] : [])])];
  const styles = groups.map(({id, label, kind}) => ({
    file: keyOf({tag: styleFile, node: id}),
    name: `${kind ? `<${kind}>` : label || id} (${styleFile})`,
  }));
  const files = new Set([
    '',
    styleFile,
    ...styles.map(({file}) => file),
    ...Object.keys(sources),
    ...builtIns,
  ]);
  const others = Object.keys(drafts.value).filter((key) => !files.has(key));
  // What it is about may be gone, by undo or by someone else; what was typed is still there
  let key = keyOf(openFile.value);
  if (!isBuiltIn && !files.has(key) && !others.includes(key)) key = tag === styleFile ? styleFile : '';
  const file = fileOfKey(key);
  return (
    <>
      <div class="controls">
        <select
          class="files"
          aria-label="file"
          value={files.has(key) || others.includes(key) ? key : file.tag!}
          onChange={(event) => (openFile.value = fileOfKey(event.currentTarget.value))}
        >
          <Entry file="" name="the app (HTML)" />
          {others.length > 0 && (
            <optgroup label="typed, not applied">
              {others.map((other) => (
                <Entry key={other} file={other} name={nameOf(other)} />
              ))}
            </optgroup>
          )}
          <optgroup label="lids: how it looks">
            <Entry file={styleFile} name={`the app (${styleFile})`} />
            {styles.map((style) => (
              <Entry key={style.file} {...style} />
            ))}
          </optgroup>
          {Object.keys(sources).length > 0 && (
            <optgroup label="your own nodes">
              {Object.keys(sources).map((name) => (
                <Entry key={name} file={name} name={`${name}.js`} />
              ))}
            </optgroup>
          )}
          <optgroup label="built-in nodes, to read or make your own">
            {builtIns.map((name) => (
              <Entry key={name} file={name} name={`${infoOf(name).title} (${name}.js)`} />
            ))}
          </optgroup>
        </select>
      </div>
      {file.tag === styleFile ? (
        <StyleFile key={key} file={key} id={file.node} />
      ) : file.tag ? (
        <NodeFile key={key} file={key} tag={file.tag} node={file.node} />
      ) : (
        <AppFile />
      )}
    </>
  );
}

/** Apply and revert, under each file. `clash` says what else applying would take back: then it takes a second press. */
function Buttons({
  file,
  clash,
  name = 'apply changes',
  isGone = false,
  onApply,
  onRevert,
  children,
}: {
  file: string;
  clash: string;
  name?: string;
  isGone?: boolean;
  onApply(anyway: boolean): void;
  onRevert?(): void;
  children?: ComponentChildren;
}) {
  const isWaiting = Boolean(drafts.value[file]);
  return (
    <>
      <p class="clash" role="status">
        {clash}
      </p>
      <div class="controls">
        <button
          type="button"
          class="icon-ok"
          disabled={!isWaiting || isGone}
          title="Ctrl/⌘ Enter"
          onClick={() => onApply(Boolean(clash))}
        >
          {clash ? 'apply anyway' : name}
        </button>
        <button
          type="button"
          class="icon-cw"
          disabled={!isWaiting}
          onClick={() => {
            dropDraft(file);
            onRevert?.();
          }}
        >
          revert
        </button>
        {children}
      </div>
    </>
  );
}
const clashes = (what: string) =>
  `${what} since you began to type. Apply anyway, and all of it is as you typed; undo brings the other back.`;

function AppFile() {
  const text = drafts.value['']?.text;
  const [problem, setProblem] = useState('');
  const [clash, setClash] = useState('');
  const forget = () => {
    setProblem('');
    setClash('');
  };
  const applyText = (anyway = false) => {
    const draft = drafts.peek()[''];
    if (!draft) return;
    try {
      const mine = openText(draft.text);
      const now = appSource.peek();
      // What the canvas changed meanwhile stays
      const both = anyway || now === draft.from ? mine : rebase(openText(draft.from), mine, openText(now));
      if (!both) {
        setProblem('');
        return setClash(clashes('The app changed in the same place'));
      }
      // Read once more: a wire typed to a node that is gone by now gets a loose end
      const next = both === mine ? mine : openText(toHtml(both));
      // As a patch, so that the elements of other nodes stay where they are
      edit((current) => apply(current, diff(current, next)), '', true);
      applied('', draft.text);
      forget();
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
        onChange={(value) => {
          setClash('');
          type('', value, appSource.peek());
        }}
        onApply={applyText}
      />
      {problem && <p class="code-problem">{problem}</p>}
      <Buttons file="" clash={clash} onApply={applyText} onRevert={forget}>
        <RunAsPage />
        {can.download && (
          <button type="button" class="icon-export" onClick={downloadApp}>
            save as HTML
          </button>
        )}
      </Buttons>
    </>
  );
}

const RunAsPage = () =>
  can.popUp ? (
    <button type="button" class="icon-popup" title="run the saved page in a new tab" onClick={previewApp}>
      run as page
    </button>
  ) : null;

/** The CSS of a lid: the app's, or that of the group `id` in it. */
function StyleFile({file, id}: {file: string; id?: string}) {
  const saved = () => (id ? (groupById.peek().get(id)?.style ?? '') : doc.peek().info.style);
  const group = id ? groupById.value.get(id) : undefined;
  const isGone = Boolean(id && !group);
  const style = group ? (group.style ?? '') : doc.value.info.style;
  const draft = drafts.value[file];
  const [clash, setClash] = useState('');
  const applyDraft = (anyway = false) => {
    if (!draft || isGone) return;
    if (!anyway && saved() !== draft.from) return setClash(clashes('This style changed'));
    setStyle(draft.text, id);
    applied(file, draft.text);
    setClash('');
  };
  const example = doc.value.nodes.find((node) => node.lid && node.group === group?.id);
  return (
    <>
      <p class="mm-info">
        {isGone ? (
          'The box this was typed for is gone. Undo may bring it back; until then this waits here. '
        ) : group ? (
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
        name={file}
        language="css"
        value={draft?.text ?? style}
        onChange={(value) => {
          setClash('');
          type(file, value, saved());
        }}
        onApply={applyDraft}
      />
      <Buttons file={file} clash={clash} isGone={isGone} onApply={applyDraft} onRevert={() => setClash('')}>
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
      </Buttons>
    </>
  );
}

function NodeFile({file, tag, node}: {file: string; tag: string; node?: string}) {
  // One that undo took out of the app is still one's own, and applying puts it back
  const own = isOwnTag(tag);
  const [builtIn, setBuiltIn] = useState('');
  const draft = drafts.value[file];
  const [failure, setFailure] = useState<Problem>();
  const [clash, setClash] = useState('');
  useEffect(() => {
    if (!own) readFile(fileOf(tag)).then(setBuiltIn);
  }, [tag, own]);
  const saved = own ? (doc.value.sources[tag] ?? '') : builtIn;
  const text = draft?.text ?? saved;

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

  const applyDraft = async (anyway = false) => {
    if (!draft) return;
    const {text, from} = draft;
    if (own) {
      const before = doc.peek().sources[tag];
      if (!anyway && before !== undefined && before !== from) return setClash(clashes('This code changed'));
      const sources = {...doc.peek().sources, [tag]: text};
      if (!(await attempt(sources, tag))) return;
      clearProblem(tag);
      addSource(tag, text);
      applied(file, text);
      setClash('');
      return;
    }
    // A built-in node: this one becomes a kind of its own
    if (isRefused()) return;
    const same = doc.peek().nodes.filter((item) => item.tag === tag);
    const target =
      same.find(({id}) => id === node) ??
      same.find(({id}) => selection.peek().has(id)) ??
      (!node && same.length === 1 ? same[0] : undefined);
    if (!target)
      return say(same.length ? 'Select the node this is for first' : 'Add this node to the app first');
    const made = fork(doc.peek(), target.id, text);
    if (!(await attempt(made.doc.sources, made.tag))) return;
    edit((current) => fork(current, target.id, text).doc, '', true);
    applied(file, text);
    say(`“${target.id}” is now your own kind of node, ${made.tag}. The others stay as they were.`);
    select([target.id]);
    openCode(doc.peek().nodes.find((item) => item.id === target.id)!.tag, target.id);
  };

  const problem = failure ?? (own ? problems.value[tag] : undefined);
  // A box is changed by its wiring
  const isBox = !own && Boolean(builtInBox(tag));
  return (
    <>
      {(draft || saved !== '') && (
        <CodeEditor
          name={file}
          language="js"
          value={text}
          problem={problem}
          onChange={(value) => {
            setClash('');
            if (!isBox) type(file, value, saved);
          }}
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
        <Buttons
          file={file}
          clash={clash}
          name={own ? 'apply changes' : 'make it my own'}
          onApply={applyDraft}
          onRevert={() => {
            setFailure(undefined);
            setClash('');
          }}
        />
      )}
    </>
  );
}
