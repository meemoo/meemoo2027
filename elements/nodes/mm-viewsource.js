// The screw that holds the lid of an app: view source, for everyone. In the editor it
// takes the lid off. In a page of its own it opens the app in the editor, where its
// wiring shows: by the address of the page, wherever that is.
//
// An app may have it anywhere in its markup, and CSS says how it looks. One that has
// none on its lid gets it by itself, at the corner of the window.
import {MmElement} from '../mm-element.js';

// The app as it was written, before its elements fill themselves
const written = globalThis.document?.querySelector('mm-graph')?.outerHTML;

// The one place where Meemoo signs an app. In a shadow, so that it looks the same in every one
const tip = `<style>
    .tip { all: initial; color: #231f20; font: 12px/1.5 Verdana, 'DejaVu Sans', sans-serif; white-space: nowrap; cursor: pointer; }
    .tip[popover] { position: fixed; animation: show 0.2s 0.2s backwards; }
    .tip[popover]:not(:popover-open) { display: none; }
    .logo, .words { box-sizing: border-box; background: #fff; border: 2px solid; }
    .words { display: flex; align-items: center; gap: 8px; padding: 5px 12px 5px 14px; border-radius: 9px; }
    /* Its open side covers the edge of the plate: one outline goes round both */
    .logo { position: relative; width: max-content; margin: 0 auto -2px; padding: 8px 14px 4px; border-bottom: 0; border-radius: 12px 12px 0 0; }
    /* A little further, as the two may meet between pixels */
    .logo::after { content: ''; position: absolute; inset: auto 0 -1px; height: 3px; background: #fff; }
    svg { display: block; width: 110px; }
    .driver { width: 48px; height: 24px; }
    /* It points at the screw */
    .right .words { flex-direction: row-reverse; padding: 5px 14px 5px 12px; }
    .right .driver { scale: -1 1; }
    @keyframes show { from { opacity: 0; translate: var(--from, 8px); } }
    @media (prefers-reduced-motion: reduce) { .tip { --from: 0px !important; } }
  </style>
  <div class="tip" popover="manual" aria-hidden="true">
    <div class="logo"><svg viewBox="41 45 518 67" fill="none" stroke-width="17.2" stroke-linecap="round" stroke-linejoin="round">
      <path stroke="#8dc63f" d="M49.6 102.6V77.8a24.25 24.25 0 0 1 48.5 0v24.8"/>
      <path stroke="#00aeef" d="M98.1 102.6V77.8a24.25 24.25 0 0 1 48.5 0v24.8M170 77.8h47.9a24.25 24.25 0 1 0-24.25 24.1H209M240 77.8h47.9a24.25 24.25 0 1 0-24.25 24.1H279"/>
      <path stroke="#9368ad" d="M310.4 102.6V77.8a24.25 24.25 0 0 1 48.5 0v24.8"/>
      <path stroke="#ef4036" d="M358.9 102.6V77.8a24.25 24.25 0 0 1 48.5 0v24.8M431.05 78.25a24.2 24.2 0 0 1 48.4 0a24.2 24.2 0 0 1-48.4 0zM501.3 78.25a24.2 24.2 0 0 1 48.4 0a24.2 24.2 0 0 1-48.4 0z"/>
      <path stroke="none" fill="#00873b" d="M98.1 55.6a32.85 32.85 0 0 1 8.6 22.2v24.8a8.6 8.6 0 0 1-17.2 0V77.8a32.85 32.85 0 0 1 8.6-22.2z"/>
      <path stroke="none" fill="#8a1a25" d="M358.9 55.6a32.85 32.85 0 0 1 8.6 22.2v24.8a8.6 8.6 0 0 1-17.2 0V77.8a32.85 32.85 0 0 1 8.6-22.2z"/>
    </svg></div>
    <div class="words">Open to see how it works
    <svg class="driver" viewBox="0 0 48 24">
      <path fill="#b9bcc1" d="M27 10h13v3H27z"/>
      <path fill="#e2e2e6" d="M27 10h13v1H27z"/>
      <path fill="#444" d="M40 10h6.5l.5.5v2l-.5.5H40z"/>
      <path fill="#8a8a90" d="M41 11h6v1h-6z"/>
      <path fill="#8dc63f" d="M7.5 4H20c2 0 1.5 3.5 3.3 3.5S24.5 5 26 5q2 0 2 2.5v8q0 2.5-2 2.5c-1.5 0-1-2.5-2.7-2.5S22 19 20 19H7.5A6.5 6.5 0 0 1 1 12.5v-2A6.5 6.5 0 0 1 7.5 4z"/>
      <path stroke="#00873b" stroke-width="3" stroke-linecap="round" d="M5.5 6.5h14M4.5 11.5h15M5.5 16.5h14"/>
    </svg></div>
  </div>`;

const home = 'https://app.meemoo.org/';

export class MmViewsource extends MmElement {
  static info = {
    title: 'view source',
    author: 'meemoo',
    description: 'a screw that takes the lid off the app, here and in its saved page',
  };
  // Where the editor is: this one, unless a page was saved by another
  static state = {editor: {type: 'string', default: home}};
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
    const {link, sign} = this
      .render(`<a data-ref="link" aria-label="take the lid off" aria-description="Meemoo: open to see how it works">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e2e2e6" stroke="#8a8a90"/>
      <path fill="#444" d="M10.2 6.0A1.8 1.8 0 1 1 13.8 6.0A1.6 1.6 0 0 0 16.3 7.4A1.8 1.8 0 1 1 18.1 10.5A1.6 1.6 0 0 0 18.1 13.5A1.8 1.8 0 1 1 16.3 16.6A1.6 1.6 0 0 0 13.8 18.0A1.8 1.8 0 1 1 10.2 18.0A1.6 1.6 0 0 0 7.7 16.6A1.8 1.8 0 1 1 5.9 13.5A1.6 1.6 0 0 0 5.9 10.5A1.8 1.8 0 1 1 7.7 7.4A1.6 1.6 0 0 0 10.2 6.0Z"/></svg><span data-ref="sign"></span></a>`);
    this.link = link;
    // Before browsers had popovers it is a screw without words
    if ('popover' in sign) this.addTip(sign);
    link.addEventListener('click', (event) => {
      this.tip?.hidePopover();
      // An editor around it hears this first, and says that it did it
      const asked = new CustomEvent('mm-viewsource', {bubbles: true, cancelable: true});
      const isDone = !this.dispatchEvent(asked);
      if (isDone || !this.isOnline) event.preventDefault();
      if (!isDone && !this.isOnline) this.handOver();
    });
  }

  addTip(sign) {
    const {link} = this;
    const shadow = sign.attachShadow({mode: 'open'});
    shadow.innerHTML = tip;
    this.tip = shadow.querySelector('.tip');
    // A finger opens the app right away
    link.addEventListener('pointerenter', ({pointerType}) => pointerType !== 'touch' && this.showTip());
    link.addEventListener('pointerleave', () => this.tip.hidePopover());
    link.addEventListener('focus', () => link.matches(':focus-visible') && this.showTip());
    link.addEventListener('blur', () => this.tip.hidePopover());
    link.addEventListener('keydown', ({key}) => key === 'Escape' && this.tip.hidePopover());
  }

  // Beside the screw, its words level with it: on the left, or the right where there is no room
  showTip() {
    const {tip} = this;
    tip.showPopover();
    const screw = this.link.getBoundingClientRect();
    const {offsetWidth: width, offsetHeight: height} = tip;
    const {clientWidth, clientHeight} = document.documentElement;
    const within = (at, size, room) => Math.max(4, Math.min(at, room - size - 4));
    const isLeft = screw.x >= width + 4 || screw.right + width + 4 > clientWidth;
    const words = tip.querySelector('.words').offsetHeight;
    tip.style.left = `${within(isLeft ? screw.x - width : screw.right, width, clientWidth)}px`;
    tip.style.top = `${within(screw.y + (screw.height + words) / 2 - height, height, clientHeight)}px`;
    tip.style.setProperty('--from', isLeft ? '8px' : '-8px');
    tip.classList.toggle('right', !isLeft);
  }

  onEditor(editor) {
    // In the editor it only takes the lid off: this page has no app of its own to link to
    if (this.closest('[data-editor]')) {
      this.link.href = '#';
      return;
    }
    // The editor reads this page by its address, if it has one that others can reach. It takes the
    // place of this page: sound and camera stop, and "back" returns to it
    const {protocol, origin, pathname, search} = location;
    this.isOnline = protocol === 'https:' || (protocol === 'http:' && editor.startsWith('http:'));
    const url = encodeURIComponent(origin + pathname + search)
      .replace(/%3A/g, ':')
      .replace(/%2F/g, '/');
    // Ours answers that address; one that someone hosts in a folder may only know what is after a `#`
    const at = editor === home ? '' : '#';
    this.link.href = new URL(this.isOnline ? `${at}view-source?url=${url}` : '#page', editor);
  }

  // From a disk: the editor opens beside it, and is given the app
  handOver() {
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
