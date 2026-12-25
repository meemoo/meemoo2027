import {openFromDisk} from '../storage/apps.ts';
import {readAs} from '../util.ts';
import {addAt} from './addNode.ts';
import {toCanvas} from './camera.ts';
import {addImage} from './dragImage.ts';

/** Files become nodes; a saved app opens. */
export async function dropFiles(event: DragEvent) {
  event.preventDefault();
  const at = toCanvas(event);
  const files = [...(event.dataTransfer?.files ?? [])];
  for (const [i, file] of files.entries()) {
    const spot = {x: at.x + i * 30, y: at.y + i * 30};
    if (/\.(html?|json)$/i.test(file.name)) {
      return openFromDisk(file);
    }
    if (file.type.startsWith('image/')) {
      // Small enough to live in the saved page; bigger ones last for this visit
      const url = file.size < 2_000_000 ? await readAs(file, 'readAsDataURL') : URL.createObjectURL(file);
      addImage(url, spot);
    } else if (file.type.startsWith('video/')) {
      addAt('mm-video-player', spot, {url: URL.createObjectURL(file)});
    } else if (file.type.startsWith('text/')) {
      addAt('mm-ui-textarea', spot, {value: await readAs(file, 'readAsText')});
    }
  }
}
