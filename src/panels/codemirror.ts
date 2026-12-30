import {basicSetup} from 'codemirror';
import {EditorView, keymap} from '@codemirror/view';
import {EditorState, Prec} from '@codemirror/state';
import {css} from '@codemirror/lang-css';
import {html} from '@codemirror/lang-html';
import {javascript, javascriptLanguage} from '@codemirror/lang-javascript';
import {syntaxHighlighting, syntaxTree} from '@codemirror/language';
import {linter, setDiagnostics, type Diagnostic} from '@codemirror/lint';
import type {CompletionContext} from '@codemirror/autocomplete';
import {classHighlighter} from '@lezer/highlight';
import type {Problem} from '../runtime/own.ts';

/** What a node has to work with, offered after "this." */
const members: [string, string, string][] = [
  ['values', 'property', 'the inputs’ values now'],
  ['emit', 'method', '(name, value): send to an output'],
  ['requestUpdate', 'method', '(): run update() on the next frame'],
  ['persist', 'method', '(name, value): keep a value changed inside the node'],
  ['render', 'method', '(html): add markup; returns its data-ref parts'],
  ['pointerPosition', 'method', '(event, element): in the element’s own pixels'],
  ['canvas', 'property', 'MmImageElement: the picture'],
  ['context', 'property', 'MmImageElement: its 2d context'],
  ['resizeCanvas', 'method', '(width, height): only clears it on a change'],
];
function complete(context: CompletionContext) {
  const word = context.matchBefore(/this\.\w*/);
  if (!word) return null;
  return {
    from: word.from + 5,
    options: members.map(([label, type, detail]) => ({label, type, detail})),
  };
}

/** Marks what the parser can't read. */
const syntaxLinter = linter((view) => {
  const found: Diagnostic[] = [];
  syntaxTree(view.state).iterate({
    enter(node) {
      if (!node.type.isError || found.length > 5) return;
      const to = Math.min(view.state.doc.length, Math.max(node.to, node.from + 1));
      found.push({
        from: Math.min(node.from, to),
        to,
        severity: 'error',
        message: 'This can’t be read as JavaScript',
      });
    },
  });
  return found;
});

interface Options {
  text: string;
  language: 'js' | 'html' | 'css';
  readOnly: boolean;
  onChange(text: string): void;
  onApply(): void;
}

export function createEditor(
  parent: HTMLElement,
  {text, language, readOnly, onChange, onApply}: Options
): EditorView {
  const run = () => {
    onApply();
    return true;
  };
  return new EditorView({
    parent,
    doc: text,
    extensions: [
      Prec.highest(
        keymap.of([
          {key: 'Mod-Enter', run, preventDefault: true},
          {key: 'Mod-s', run, preventDefault: true},
        ])
      ),
      basicSetup,
      EditorState.readOnly.of(readOnly),
      syntaxHighlighting(classHighlighter),
      language === 'js'
        ? [javascript(), javascriptLanguage.data.of({autocomplete: complete}), syntaxLinter]
        : language === 'css'
          ? css()
          : html(),
      EditorView.contentAttributes.of({'aria-label': 'source'}),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange(update.state.doc.toString());
      }),
    ],
  });
}

/** Points at the line that failed when the code ran. */
export function showProblem(view: EditorView, problem?: Problem) {
  const {doc} = view.state;
  const line = problem?.line && problem.line <= doc.lines ? doc.line(problem.line) : null;
  view.dispatch(
    setDiagnostics(
      view.state,
      line && problem ? [{from: line.from, to: line.to, severity: 'error', message: problem.message}] : []
    )
  );
}
