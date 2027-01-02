// A repository with an element of its own, that builds on ours: a sound, for <mm-audio-out>.
import {expect, type Page} from '@playwright/test';

const root = 'https://elements.example/repo@1.0.0/';
export const humAddress = `${root}elements/nodes/x-hum.js`;
const files: Record<string, string> = {
  'elements/nodes/x-hum.js': `import {MmSoundElement} from '../lib/sound.js';
import {pitch} from '../x/pitch.js';

export class XHum extends MmSoundElement {
  static info = {title: 'hum', description: 'hums'};
  static inputs = {pitch: {type: 'float', default: pitch}};
  build(context) {
    const tone = context.createOscillator();
    tone.start();
    return {output: tone, params: {pitch: tone.frequency}, stop: () => tone.stop()};
  }
}
XHum.define('x-hum');
`,
  'elements/x/pitch.js': `import {baseType} from '../lib/types.js';

export const pitch = baseType('float:hz') === 'float' ? 220 : 0;
`,
};

/** Serves it, and lists what was asked for there. */
export async function serveElsewhere(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route(`${root}**`, (route) => {
    const path = route.request().url().slice(root.length);
    asked.push(path);
    return route.fulfill({
      status: path in files ? 200 : 404,
      contentType: 'text/javascript',
      headers: {'Access-Control-Allow-Origin': '*'},
      body: files[path] ?? '',
    });
  });
  return asked;
}

/** It can only be heard if it and <mm-audio-out> have the same lib/sound.js. */
export async function expectHum(page: Pick<Page, 'locator'>) {
  const hum = page.locator('x-hum');
  await expect.poll(() => hum.evaluate((node: any) => node.values?.pitch)).toBe(220);
  await page.locator('mm-audio-out').getByRole('button', {name: 'play'}).click();
  await expect.poll(() => hum.evaluate((node: any) => node.parts.size)).toBe(1);
}
