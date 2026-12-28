// Into the camera, a variation of it, and down to the code of a node.
import {stopMotion} from './parts.ts';

export default async () => {
  const stage = await stopMotion('06-inside');
  const {page} = stage;
  await page.getByRole('link', {name: 'take the lid off', exact: true}).click();
  await stage.wait(700);
  await page.keyboard.press('f');
  await stage.wait(700);
  await stage.record();
  await stage.click(page.getByRole('button', {name: 'take the lid off camera', exact: true}), 900);
  await stage.wait(700);
  await page.keyboard.press('f');
  await stage.wait(1400);
  await stage.click(page.getByRole('button', {name: 'make variation'}), 900);
  await stage.wait(1500);
  await stage.click(page.getByRole('button', {name: /^take the lid off (?!camera$)/}).first(), 900);
  await stage.wait(2200);
  await stage.cut();
};
