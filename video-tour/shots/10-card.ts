import {Stage, here} from '../stage.ts';

export default async () => {
  const stage = await Stage.open('10-card', {at: `file://${here}card.html`});
  await stage.record();
  await stage.shell.evaluate(() => {
    document.getElementById('tour-pointer')?.remove();
    for (const animation of document.getAnimations()) (animation.cancel(), animation.play());
  });
  await stage.wait(5000);
  await stage.cut();
};
