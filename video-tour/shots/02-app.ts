// From the animation out to the app around it, and a few more frames.
import {stopMotion} from './parts.ts';

export default async () => {
  const stage = await stopMotion('02-app');
  const {page} = stage;
  await stage.zoom(page.locator('mm-animation canvas:visible').first(), 0);
  await stage.wait(300);
  await stage.record();
  await stage.wait(500);
  await stage.zoom(undefined, 1300);
  const capture = page.locator('#capture button');
  for (let i = 0; i < 4; i++) {
    await stage.click(capture, i ? 60 : 900);
    await stage.wait(550);
  }
  await stage.wait(1800);
  await stage.cut();
};
