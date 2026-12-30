// The screw that holds the lid of an app: view source, for everyone. In the editor it
// takes the lid off. In a page of its own it opens the app in the editor, where its
// wiring shows.
//
// An app may have it anywhere in its markup, and CSS says how it looks. One that has
// none on its lid gets it by itself, at the corner of the window.
import {MmElement} from '../mm-element.js';

// The app as it was written, before its elements fill themselves
const written = globalThis.document?.querySelector('mm-graph')?.outerHTML;

export class MmViewsource extends MmElement {
  static info = {
    title: 'view source',
    author: 'meemoo',
    description: 'a screw that takes the lid off the app, here and in its saved page',
  };
  // Where the editor is; a saved page says so. If it doesn't end with a slash,
  // it is that of this very app, as in …/view-source?url=…: then the screw is only a link to it
  static state = {editor: {type: 'string', default: 'https://app.meemoo.org/'}};
  static css = `
    mm-viewsource { display: block; width: max-content; position: fixed; right: 2px; bottom: 2px; z-index: 1000; }
    mm-graph mm-viewsource { position: static; z-index: auto; }
    mm-viewsource a { display: block; padding: 8px; border-radius: 50%; opacity: 0.8; }
    mm-viewsource a:is(:hover, :focus-visible) { opacity: 1; }
    mm-viewsource svg { display: block; box-sizing: border-box; width: 28px; height: 28px; padding: 2px; rotate: -20deg; transition: rotate 0.25s; }
    mm-viewsource a:hover svg { rotate: 25deg; }
    @media (prefers-reduced-motion: reduce) { mm-viewsource svg { transition: none; } }
    @media print { mm-viewsource { display: none; } }
  `;

  setup() {
    this.link = this
      .render(`<a data-ref="link" target="_blank" title="take the lid off: see how this is wired" aria-label="take the lid off">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e2e2e6" stroke="#8a8a90"/>
      <path fill="#444" d="M10.4 5.2A1.9 1.9 0 0 1 13.6 5.2A2.9 2.9 0 0 0 17.1 7.2A1.9 1.9 0 0 1 18.7 10.0A2.9 2.9 0 0 0 18.7 14.0A1.9 1.9 0 0 1 17.1 16.8A2.9 2.9 0 0 0 13.6 18.8A1.9 1.9 0 0 1 10.4 18.8A2.9 2.9 0 0 0 6.9 16.8A1.9 1.9 0 0 1 5.3 14.0A2.9 2.9 0 0 0 5.3 10.0A1.9 1.9 0 0 1 6.9 7.2A2.9 2.9 0 0 0 10.4 5.2Z"/></svg></a>`).link;
    this.link.addEventListener('click', (event) => {
      // An editor around it hears this first, and says that it did it
      const asked = new CustomEvent('mm-viewsource', {bubbles: true, cancelable: true});
      const isDone = !this.dispatchEvent(asked);
      if (isDone || this.isHandedOver) event.preventDefault();
      if (!isDone && this.isHandedOver) this.open();
    });
  }

  onEditor(editor) {
    this.isHandedOver = editor.endsWith('/');
    this.link.href = this.isHandedOver ? editor + '#page' : editor;
    // The link takes the place of this page: its sound and camera stop, and "back" returns to it
    this.link.target = this.isHandedOver ? '_blank' : '';
  }

  open() {
    const {href} = this.link;
    const opened = window.open(href, '_blank');
    if (!opened) return;
    // It says when it is there; only it gets the app
    const answer = ({source, origin, data}) => {
      if (source !== opened || origin !== new URL(href).origin || data !== 'meemoo-ready') return;
      window.removeEventListener('message', answer);
      opened.postMessage({meemoo: written}, origin);
    };
    window.addEventListener('message', answer);
  }
}
MmViewsource.define('mm-viewsource');
