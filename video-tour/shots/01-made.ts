// The animation alone, playing.
import {stopMotion} from './parts.ts';

export default async () => {
  const stage = await stopMotion('01-made');
  await stage.zoom(stage.page.locator('mm-animation canvas:visible').first(), 0);
  await stage.move({x: 1590, y: 890}, 50);
  await stage.wait(400);
  await stage.record();
  await stage.wait(6500);
  await stage.cut();
};
