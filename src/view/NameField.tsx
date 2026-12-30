import type {HTMLAttributes} from 'preact';
import {useLayoutEffect, useRef} from 'preact/hooks';

/**
 * A name that is edited in place. Enter keeps it, and so does going elsewhere; Escape brings
 * back what was there.
 */
export function NameField({
  value,
  save,
  done,
  ...props
}: Omit<HTMLAttributes<HTMLInputElement>, 'role'> & {
  placeholder?: string;
  size?: number;
  readOnly?: boolean;
  value: string;
  save(text: string): void;
  /** For a field that is only there while someone types: it starts selected, and this ends it. */
  done?(): void;
}) {
  const field = useRef<HTMLInputElement>(null);
  /** As it was when someone came: only what they changed is saved. */
  const before = useRef(value);
  useLayoutEffect(() => {
    if (!done) return;
    field.current!.focus();
    field.current!.select();
  }, []);
  // Never replace text while someone types
  useLayoutEffect(() => {
    if (document.activeElement !== field.current) field.current!.value = value;
  }, [value]);
  return (
    <input
      type="text"
      {...props}
      ref={field}
      defaultValue={value}
      onFocus={(event) => (before.current = event.currentTarget.value)}
      onKeyDown={(event) => {
        const {key, isComposing, currentTarget} = event;
        if (isComposing || (key !== 'Enter' && key !== 'Escape')) return;
        if (key === 'Escape') currentTarget.value = before.current;
        currentTarget.blur();
      }}
      onBlur={(event) => {
        const text = event.currentTarget.value;
        // What it is called in the end may be another name
        event.currentTarget.value = value;
        done?.();
        if (text !== before.current) save(text);
      }}
    />
  );
}
