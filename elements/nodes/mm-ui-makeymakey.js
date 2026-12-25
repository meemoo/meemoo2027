import {MmElement} from '../mm-element.js';
import {isTyping} from '../lib/keys.js';

const outputForKey = {' ': 'space', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'};
const messages = {space: 'Space!', click: 'Click!', up: 'Up!', down: 'Down!', left: 'Left!', right: 'Right!'};

export class MmUiMakeymakey extends MmElement {
  static info = {title: 'makeymakey', author: 'meemoo', description: 'makeymakey board'};
  static outputs = Object.fromEntries(Object.keys(messages).map((name) => [name, {type: 'bang'}]));
  static css = `
    mm-ui-makeymakey { display: block; padding: 4px; }
    mm-ui-makeymakey .mm-board { display: grid; gap: 4px; max-width: 12em; padding: 8px;
      border: 2px solid; border-radius: 8px;
      grid-template-areas: '. up .' 'left . right' '. down .' 'space space click'; }
  `;

  setup() {
    // prettier-ignore
    const buttons = [
      ['up', '↑'], ['left', '←'], ['right', '→'], ['down', '↓'], ['space', 'space'], ['click', 'click'],
    ].map(([name, text]) =>
      `<button type="button" data-output="${name}" style="grid-area: ${name}" aria-label="${name}">${text}</button>`
    );
    const {board, info, active} = this.render(`
      <div class="mm-board" data-ref="board">${buttons.join('')}</div>
      <div class="mm-info" data-ref="info"></div>
      <label><input type="checkbox" data-ref="active" checked> active</label>`);
    this.info = info;
    // Focus would let the space key also press the button
    board.addEventListener('pointerdown', (event) => event.preventDefault());
    board.addEventListener('click', (event) => {
      const name = event.target.dataset.output;
      if (name) this.press(name);
    });
    this.keydown = (event) => {
      const name = outputForKey[event.key];
      if (!name || !active.checked || event.ctrlKey || event.altKey || event.metaKey || isTyping(event))
        return;
      event.preventDefault();
      this.press(name);
    };
    this.windowClick = (event) => {
      if (active.checked && !event.composedPath().includes(this)) this.press('click');
    };
  }

  connected() {
    window.addEventListener('keydown', this.keydown, {capture: true});
    window.addEventListener('click', this.windowClick);
  }

  disconnected() {
    window.removeEventListener('keydown', this.keydown, {capture: true});
    window.removeEventListener('click', this.windowClick);
  }

  press(name) {
    this.info.textContent = messages[name];
    this.emit(name, true);
  }
}
MmUiMakeymakey.define('mm-ui-makeymakey');
