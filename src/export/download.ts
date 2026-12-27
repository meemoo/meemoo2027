import {download} from '../../elements/lib/image.js';
import {doc, markSaved} from '../state/document.ts';
import {say} from '../state/view.ts';
import {elementModule, standalone} from './standalone.ts';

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

/** Saves a box as a module that makes it an element in any page. */
export async function downloadElement(tag: string) {
  try {
    const module = await elementModule(doc.peek(), tag);
    download(new Blob([module], {type: 'text/javascript'}), `${tag}.js`);
    say(`Saved ${tag}.js, ${sizeOf(module)}: any page that loads it has <${tag}>`);
  } catch (error) {
    say(`The element could not be made: ${(error as Error).message}`);
  }
}

/** Runs the exported page in a new tab, on this same origin where apps run. */
export async function previewApp() {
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
