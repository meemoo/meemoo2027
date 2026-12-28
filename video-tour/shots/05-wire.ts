// A loose wire shows what arrives and offers what fits. Two effects, live.
import {Stage} from '../stage.ts';

export default async () => {
  const stage = await Stage.open('05-wire');
  const {page, editor} = stage;
  await editor.openText(`<mm-graph data-title="Wires">
    <mm-camera id="camera" lid data-at="0,0" resolution="240x240" data-size="300,430"></mm-camera></mm-graph>`);
  await stage.wait(1200);
  await stage.startCamera();
  await page.mouse.click(8, 700);
  const camera = (await editor.box('camera').boundingBox())!;
  const right = camera.x + camera.width;
  const add = async (from: [string, 'out', string], to: {x: number; y: number}, name: string) => {
    await stage.drag(editor.hole(...from), to, 900);
    await stage.wait(700);
    await stage.click(page.locator('.loose .plug').first(), 200);
    await stage.wait(500);
    await page.keyboard.type(name, {delay: 90});
    await stage.wait(300);
    await page.keyboard.press('Enter');
    await stage.wait(1300);
  };
  await stage.record();
  await stage.wait(300);
  await add(['camera', 'out', 'stream'], {x: right + 50, y: camera.y + 170}, 'mono');
  const mono = (await page.locator('mm-image-monochrome').first().getAttribute('id'))!;
  await add([mono, 'out', 'image'], {x: right + 350, y: camera.y + 170}, 'tile');
  await stage.move({x: 420, y: 700}, 500);
  await page.keyboard.press('f');
  await stage.wait(1500);
  await stage.cut();
};
