// CodeMirror, loaded when the source panel opens.
import {useEffect, useRef} from 'preact/hooks';
import type {EditorView} from '@codemirror/view';
import type {Problem} from '../runtime/own.ts';

interface Props {
  /** Another name, another document: history and scroll start afresh. */
  name: string;
  value: string;
  language: 'js' | 'html' | 'css';
  problem?: Problem;
  onChange(text: string): void;
  onApply(): void;
}

export function CodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const {name, value, language, problem} = props;

  useEffect(() => {
    let stopped = false;
    import('./codemirror.ts').then(({createEditor}) => {
      if (stopped) return;
      view.current = createEditor(host.current!, {
        text: latest.current.value,
        language,
        onChange: (text) => latest.current.onChange(text),
        onApply: () => latest.current.onApply(),
      });
    });
    return () => {
      stopped = true;
      view.current?.destroy();
      view.current = null;
    };
  }, [name, language]);

  // Changed from outside: undo, another person, the canvas
  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    editor.dispatch({changes: {from: 0, to: editor.state.doc.length, insert: value}});
  }, [value]);

  useEffect(() => {
    import('./codemirror.ts').then(({showProblem}) => view.current && showProblem(view.current, problem));
  }, [problem]);

  return <div class="code" ref={host} />;
}
