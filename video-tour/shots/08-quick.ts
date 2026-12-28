// Quick cuts: a phone, four themes, two people.
import {Stage, ffmpeg} from '../stage.ts';

export default async () => {
  const names: string[] = [];
  const phone = await Stage.open('08-phone', {at: '#example/stop-motion', width: 390, height: 700});
  await phone.startCamera();
  await phone.page.getByRole('link', {name: 'take the lid off', exact: true}).click();
  await phone.wait(900);
  await phone.record();
  await phone.shell.mouse.move(195, 400);
  for (let i = 0; i < 70; i++) {
    await phone.shell.mouse.wheel(0, 11);
    await phone.wait(16);
  }
  await phone.wait(500);
  await phone.cut();
  names.push('08-phone');

  for (const theme of ['mac-classic', 'windows-me', 'blender', 'meemoo-2012']) {
    const stage = await Stage.open(`08-${theme}`, {at: '#example/camdoodle', theme});
    await stage.startCamera();
    await stage.page.getByText('Send image').first().click();
    await stage.page.keyboard.press('f');
    await stage.wait(600);
    await stage.record();
    await stage.wait(1000);
    await stage.cut();
    names.push(`08-${theme}`);
  }

  const {openFor} = await import('../../tests/embed/host.ts');
  const two = await Stage.open('08-two', {width: 1800, height: 1012});
  const {frames} = await openFor(two.shell, ['Ada', 'Bob'], {
    'node:size': {tag: 'mm-ui-hslider', x: 60, y: 200, w: 220, h: 50, attrs: {value: '40', max: '140'}},
    'node:dot': {
      tag: 'mm-image-circle',
      x: 400,
      y: 160,
      w: 300,
      h: 300,
      attrs: {fill: '#29C6AD', x: '150', y: '150'},
    },
    'wire:a': {from: {node: 'size', port: 'value'}, to: {node: 'dot', port: 'r'}, color: '#00C2EE'},
  });
  await two.shell.setViewportSize({width: 1800, height: 1012});
  await two.wait(600);
  const slider = (await frames[0].locator('mm-ui-hslider input').boundingBox())!;
  const at = (part: number) => ({x: slider.x + slider.width * part, y: slider.y + slider.height / 2});
  await two.move(at(0.3), 10);
  await two.record();
  await two.drag(at(0.3), at(0.95), 1000);
  await two.drag(frames[0].locator('.node[data-node=dot] .node-name'), {x: 700, y: 640}, 900);
  await two.wait(500);
  await two.cut();
  names.push('08-two');

  const inputs = names.flatMap((name) => ['-i', `out/takes/${name}.mp4`]);
  await ffmpeg(
    ...inputs,
    '-filter_complex',
    `concat=n=${names.length}`,
    '-crf',
    '14',
    'out/takes/08-quick.mp4'
  );
};
