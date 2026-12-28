// What several shots start from.
import {pose} from '../camera.ts';
import {Stage} from '../stage.ts';

/** The stop-motion app with sixteen frames taken, playing. */
export async function stopMotion(name: string) {
  const stage = await Stage.open(name, {at: '#example/stop-motion'});
  const {page} = stage;
  await stage.startCamera();
  const start = Date.now();
  for (let i = 0; i < 16; i++) {
    await stage.wait(Math.max(0, start + i * pose - Date.now()));
    await page.locator('#capture button').click();
  }
  await page.locator('mm-animation').getByRole('button', {name: 'play', exact: true}).click();
  await stage.wait(300);
  return stage;
}
