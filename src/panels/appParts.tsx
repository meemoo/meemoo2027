// Parts of the app panel, for an app of your own and a shared one.
import type {Info} from '../model/doc.ts';
import {setInfo} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {openFromDisk} from '../storage/apps.ts';
import {classes} from '../util.ts';
import {NameField} from '../view/NameField.tsx';

export const OpenFile = () => (
  <label class="button icon-folder-open" title="open a saved page or old .json">
    open file
    <input
      type="file"
      accept=".html,.htm,.json"
      onChange={async (event) => {
        const input = event.currentTarget;
        if (input.files?.[0]) await openFromDisk(input.files[0]);
        input.value = '';
      }}
    />
  </label>
);

export function InfoField({
  name,
  label,
  placeholder,
  big,
  transform = (text) => text,
}: {
  name: keyof Omit<Info, 'parents' | 'style'>;
  label: string;
  placeholder?: string;
  big?: boolean;
  transform?: (text: string) => string;
}) {
  return (
    <NameField
      class={classes('info-field plain', big && 'big')}
      aria-label={label}
      title={`${label}, click to edit`}
      placeholder={placeholder ?? label}
      value={doc.value.info[name]}
      save={(text) => setInfo({[name]: transform(text)})}
    />
  );
}
