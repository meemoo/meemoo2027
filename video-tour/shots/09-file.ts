// Saved with the app's own button, then opened as the file it is.
import {writeFile} from 'node:fs/promises';
import {Stage, ffmpeg, here} from '../stage.ts';
import {stopMotion} from './parts.ts';

export default async () => {
  const stage = await stopMotion('09a');
  const {page} = stage;
  await stage.record();
  await stage.click(page.locator('.panel-tabs button', {hasText: /^app$/}), 700);
  await stage.wait(500);
  const save = page.getByRole('button', {name: 'save as HTML'});
  await stage.click(save, 700);
  await stage.wait(700);
  await stage.cut({close: false});
  const {data} = await stage.editor.download(() => save.click());
  await stage.close();

  const file = `${here}out/stop-motion.html`;
  await writeFile(file, data);
  const saved = await Stage.open('09b', {at: `file://${file}`});
  await saved.shell.getByRole('button', {name: 'start camera'}).first().click();
  await saved.wait(1500);
  for (let i = 0; i < 12; i++) {
    await saved.shell.locator('#capture button').click();
    await saved.wait(480);
  }
  await saved.shell.locator('mm-animation').getByRole('button', {name: 'play', exact: true}).click();
  await saved.record();
  await saved.wait(900);
  await saved.move(saved.shell.locator('mm-viewsource'), 1100);
  await saved.wait(1600);
  await saved.cut();
  await ffmpeg(
    '-i',
    'out/takes/09a.mp4',
    '-i',
    'out/takes/09b.mp4',
    '-filter_complex',
    'concat=n=2',
    '-crf',
    '14',
    'out/takes/09-file.mp4'
  );
};
