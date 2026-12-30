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
  readOnly?: boolean;
  onChange(text: string): void;
  onApply(): void;
}

export function CodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  /** While `value` goes in: that is no change of the person at the keyboard. */
  const isFilling = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  const {name, value, language, problem, readOnly = false} = props;

  useEffect(() => {
    let stopped = false;
    import('./codemirror.ts').then(({createEditor}) => {
      if (stopped) return;
      view.current = createEditor(host.current!, {
        text: latest.current.value,
        language,
        readOnly,
        onChange: (text) => isFilling.current || latest.current.onChange(text),
        onApply: () => latest.current.onApply(),
      });
    });
    return () => {
      stopped = true;
      view.current?.destroy();
      view.current = null;
    };
  }, [name, language, readOnly]);

  // Changed from outside: undo, another person, the canvas. Said back, it would become a draft, and
  // with several changes in a row the old and the new would replace each other for ever
  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    isFilling.current = true;
    try {
      editor.dispatch({changes: {from: 0, to: editor.state.doc.length, insert: value}});
    } finally {
      isFilling.current = false;
    }
  }, [value]);

  useEffect(() => {
    import('./codemirror.ts').then(({showProblem}) => view.current && showProblem(view.current, problem));
  }, [problem]);

  return <div class="code" ref={host} />;
}
