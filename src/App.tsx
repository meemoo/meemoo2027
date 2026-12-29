import {Message, OldNote, Panels} from './panels/Panels.tsx';
import {Canvas} from './view/Canvas.tsx';
import {Path, WindowHole} from './view/Lid.tsx';
import {Everyone} from './view/People.tsx';
import {wireColors} from './model/doc.ts';

export const App = () => (
  <>
    <footer>
      <a href="https://meemoo.org/" target="_blank" rel="noreferrer">
        meemoo
      </a>{' '}
      »{' '}
      <a href="https://github.com/meemoo/meemoo2027" target="_blank" rel="noreferrer">
        source
      </a>
    </footer>
    <Canvas />
    <Path />
    <WindowHole />
    <Panels />
    <Everyone />
    <OldNote />
    <Message />
    {/* Offered by every color picker, as in 2012 */}
    <datalist id="swatches">
      {[...wireColors, '#ff0000', '#ffff00', '#00ff00', '#0000ff', '#000000', '#808080', '#ffffff'].map(
        (color) => (
          <option key={color} value={color} />
        )
      )}
    </datalist>
  </>
);
