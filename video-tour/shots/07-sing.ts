// Four heads, one melody, with sound: the example, with a look of its own.
// Filmed twice, once for the sound and once slowly: drawing the heads takes a
// computer without a graphics card a fifth of a second.
import {readFile} from 'node:fs/promises';
import {ffmpeg, here, Stage} from '../stage.ts';

const look = `<style>
body { margin: 0; background: #0d1216; }
mm-graph {
  display: grid;
  grid-template-areas: 'a b c d' 'm m m m';
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: 1fr 210px;
  gap: 14px;
  height: 94vh;
  padding: 14px;
  box-sizing: border-box;
}
#soprano { grid-area: a; }
#alto { grid-area: b; }
#tenor { grid-area: c; }
#bass { grid-area: d; }
#melody { grid-area: m; background: #fff; border-radius: 8px; }
chimera-singer { min-width: 0; min-height: 0; overflow: hidden; }
#words, #out { position: absolute; opacity: 0; pointer-events: none; }
</style>`;
const [seconds, slow] = [9, 6];

/** Answers where in the song the take starts. */
async function sing(name: string, slow: number) {
  const stage = await Stage.open(name, {slow});
  const {page, editor} = stage;
  const quartet = await readFile(`${here}../src/examples/quartet.html`, 'utf8');
  await editor.openText(quartet.replace(/<mm-graph[^>]*>/, `$&${look}`));
  await stage.wait(2000);
  await page.keyboard.press('b');
  await stage.wait(1200);
  await stage.move({x: 1590, y: 895}, 50);
  const out = page.locator('mm-audio-out');
  await out.locator('button').evaluate((button: HTMLElement) => button.click());
  // Every voice is made before the first note
  await out.locator('.mm-info', {hasText: /nodes/}).waitFor({state: 'attached', timeout: 60_000});
  const sound = !slow;
  if (sound) await stage.wait(1500);
  await stage.record({sound});
  const at = await out.evaluate((element: any) => ({song: element.patch.time(), now: Date.now() / 1000}));
  await stage.wait(1000 * (slow ? (seconds + 1.5) * slow : seconds));
  await stage.cut({sound});
  return at.song - (at.now - stage.started) / (slow || 1);
}

export default async () => {
  const heard = await sing('07a', 0);
  const seen = await sing('07b', slow);
  await ffmpeg(
    ...['-i', 'out/takes/07a.mp4', '-i', 'out/takes/07b.mp4', '-filter_complex'],
    `[1:v]setpts=PTS/${slow},trim=start=${Math.max(0, heard - seen)},setpts=PTS-STARTPTS,fps=30[v]`,
    ...[
      '-map',
      '[v]',
      '-map',
      '0:a',
      '-c:a',
      'copy',
      '-crf',
      '14',
      '-t',
      String(seconds),
      'out/takes/07-sing.mp4',
    ]
  );
  console.log(`  the song from ${heard.toFixed(2)} s, the picture from ${seen.toFixed(2)} s`);
};
