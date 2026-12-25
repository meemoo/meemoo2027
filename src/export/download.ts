import {download} from '../../elements/lib/image.js';
import {untrustedIn} from '../runtime/trust.ts';
import {doc, markSaved} from '../state/document.ts';
import {say} from '../state/view.ts';
import {standalone} from './standalone.ts';

const sizeOf = (html: string) => `${Math.round(html.length / 1024)} KB`;

/** Makes the page, or says why it can't be made. */
async function makePage(): Promise<string | null> {
  try {
    return await standalone(doc.peek());
  } catch (error) {
    say(`The page could not be made: ${(error as Error).message}`);
    return null;
  }
}

export async function downloadApp() {
  const saved = doc.peek();
  const html = await makePage();
  if (html === null) return;
  const {url, title} = saved.info;
  const name = (url || title || 'meemoo-app').replace(/[^\w.-]+/g, '-');
  download(new Blob([html], {type: 'text/html'}), `${name}.html`);
  markSaved(saved);
  say(`Saved ${name}.html, ${sizeOf(html)}: a page that runs by itself`);
}

/** Runs the exported page in a new tab. That tab shares this origin, so only with code that may run here. */
export async function previewApp() {
  const untrusted = untrustedIn(doc.peek());
  if (untrusted.length) return say(`You have not agreed to run ${untrusted.join(', ')} yet`);
  const tab = window.open('', '_blank');
  if (!tab) return say('The browser blocked the new tab');
  const html = await makePage();
  if (html === null) return tab.close();
  tab.location.href = URL.createObjectURL(new Blob([html], {type: 'text/html'}));
}

/** For a sandboxed frame, which has no downloads, and no clipboard API either; a copy command it has. */
export async function copyPage() {
  const html = await makePage();
  if (html === null) return;
  const put = (event: ClipboardEvent) => {
    event.clipboardData!.setData('text/plain', html);
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  document.addEventListener('copy', put, {once: true, capture: true});
  const done = document.execCommand('copy');
  document.removeEventListener('copy', put, {capture: true});
  say(
    done
      ? `Copied, ${sizeOf(html)}. Paste it into a file that ends in .html`
      : 'The browser did not allow copying'
  );
}
