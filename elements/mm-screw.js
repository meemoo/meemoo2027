// <mm-screw editor="https://app.meemoo.org/">: the screw that holds the lid of a
// saved page. It opens the app in the editor, where its wiring shows.
//
// Hide it with CSS: mm-screw { display: none }
import {addStyles} from './mm-element.js';

const css = `
mm-screw { position: fixed; right: 10px; bottom: 10px; z-index: 1000; }
mm-screw a { display: block; border-radius: 50%; opacity: 0.8; }
mm-screw a:is(:hover, :focus-visible) { opacity: 1; }
mm-screw svg { display: block; width: 28px; height: 28px; padding: 2px; rotate: -20deg; transition: rotate 0.25s; }
mm-screw a:hover svg { rotate: 25deg; }
@media (prefers-reduced-motion: reduce) { mm-screw svg { transition: none; } }
@media print { mm-screw { display: none; } }
`;

// The app as it was written, before its elements fill themselves
const written = document.querySelector('mm-graph')?.outerHTML;

class MmScrew extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    addStyles(css);
    const editor = this.getAttribute('editor');
    this.innerHTML = `<a target="_blank" title="take the lid off: see how this is wired" aria-label="take the lid off">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e2e2e6" stroke="#8a8a90"/>
      <path fill="#444" d="M10.4 5.2A1.9 1.9 0 0 1 13.6 5.2A2.9 2.9 0 0 0 17.1 7.2A1.9 1.9 0 0 1 18.7 10.0A2.9 2.9 0 0 0 18.7 14.0A1.9 1.9 0 0 1 17.1 16.8A2.9 2.9 0 0 0 13.6 18.8A1.9 1.9 0 0 1 10.4 18.8A2.9 2.9 0 0 0 6.9 16.8A1.9 1.9 0 0 1 5.3 14.0A2.9 2.9 0 0 0 5.3 10.0A1.9 1.9 0 0 1 6.9 7.2A2.9 2.9 0 0 0 10.4 5.2Z"/></svg></a>`;
    const link = this.firstChild;
    link.href = editor + '#page';
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const opened = window.open(link.href, '_blank');
      // It says when it is there; only it gets the app
      const answer = ({source, origin, data}) => {
        if (source !== opened || origin !== new URL(editor).origin || data !== 'meemoo-ready') return;
        window.removeEventListener('message', answer);
        opened.postMessage({meemoo: written}, origin);
      };
      if (opened) window.addEventListener('message', answer);
    });
  }
}
if (!customElements.get('mm-screw')) customElements.define('mm-screw', MmScrew);
