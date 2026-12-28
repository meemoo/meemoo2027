// One screw, and the wiring shows while everything runs on.
import {stopMotion} from './parts.ts';

export default async () => {
  const stage = await stopMotion('03-lid');
  const {page} = stage;
  await stage.record();
  await stage.wait(500);
  await stage.click(page.getByRole('link', {name: 'take the lid off', exact: true}), 1100);
  await stage.wait(700);
  await stage.move({x: 800, y: 860}, 500);
  await page.keyboard.press('f');
  await stage.wait(1500);
  // Along the wires: button, camera, animation
  await stage.move(stage.editor.hole('capture', 'out', 'bang'), 600);
  await stage.move(stage.editor.hole('camera', 'out', 'image'), 900);
  await stage.move(stage.editor.hole('film', 'out', 'animation'), 900);
  await stage.wait(1200);
  await stage.cut();
};
