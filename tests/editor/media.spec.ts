// The app has no right to the camera; after a yes it gets one from a frame beside it,
// without a restart. Browsers differ in how frames find each other, so this runs in all.
import type {Page} from '@playwright/test';
import {app, expect, node, pair, test} from './editor.ts';

/** Where the camera is, a drawn one: not every browser here has a camera to test with. */
const drawnCamera = (page: Page) =>
  page.addInitScript(() => {
    if (!location.pathname.endsWith('/door.html')) return;
    MediaDevices.prototype.getUserMedia = async function ({video, audio}: MediaStreamConstraints = {}) {
      const canvas = Object.assign(document.createElement('canvas'), {width: 320, height: 240});
      const context = canvas.getContext('2d')!;
      setInterval(() => context.fillRect(Math.random() * 300, Math.random() * 200, 9, 9), 30);
      const stream = video ? canvas.captureStream(30) : new MediaStream();
      const sound = new AudioContext().createMediaStreamDestination().stream;
      if (audio) sound.getAudioTracks().forEach((track) => stream.addTrack(track));
      return stream;
    };
  });
const cam = node('mm-camera', 'cam', 900, 0, '', 300, 460);

test('after a yes the camera runs, and the app never stopped: undo and all [trust] [camera]', async ({
  editor,
}) => {
  const {page} = editor;
  await drawnCamera(page);
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    dialog.accept();
  });
  await editor.load(app(...pair, cam));
  await editor.select('circle');
  await page.keyboard.press('Delete');
  await expect(editor.box('circle')).toHaveCount(0);
  await page.evaluate(() => void ((window as any).isSame = true));
  questions.length = 0;

  await page.locator('#start button').click();
  await expect(page.locator('mm-video-camera')).toContainText('camera: 320x240');
  expect(questions).toHaveLength(1);
  expect(questions[0]).toContain('use your camera');
  expect(await page.evaluate(() => (window as any).isSame)).toBe(true);
  expect(page.context().pages()).toHaveLength(1);
  // Again without a question; and one about the microphone leaves the camera on
  await page.locator('#stop button').click();
  await page.locator('#start button').click();
  await expect(page.locator('#stop button')).toBeVisible();
  const heard = await page.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({video: true, audio: true});
    return [
      stream instanceof MediaStream,
      stream
        .getTracks()
        .map((track) => track.kind)
        .sort(),
    ];
  });
  expect(heard).toEqual([true, ['audio', 'video']]);
  expect(questions).toHaveLength(2);
  expect(questions[1]).toContain('use your microphone');
  const track = () =>
    page.locator('mm-video-camera').evaluate((camera: any) => camera.stream?.getTracks()[0].readyState);
  await expect.poll(track).toBe('live');

  await editor.title('hslider').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor.box('circle')).toBeVisible();
});

test('the way to the camera leads nowhere else, and ends with the app [trust]', async ({editor}) => {
  const {page, shell} = editor;
  await drawnCamera(page);
  page.on('dialog', (dialog) => dialog.accept());
  await editor.load(app(cam));
  const home = shell.url();
  // It listens for whoever shows it the way
  await page.evaluate(() => {
    const w = window as any;
    let room: any;
    Object.defineProperty(window, 'meemooRoom', {
      get: () => room,
      set(value) {
        room = value;
        try {
          w.caller = String((arguments.callee as any).caller);
        } catch (error) {
          w.caller = (error as Error).name;
        }
      },
      configurable: true,
    });
  });
  await page.locator('#start button').click();
  await expect(page.locator('mm-video-camera')).toContainText('camera: 320x240');
  const tried = await page.evaluate(async () => {
    const {meemooRoom: room, caller} = window as any;
    const attempt = (code: string) => {
      try {
        return String(room.eval(code));
      } catch (error) {
        return (error as Error).name;
      }
    };
    const results = [
      attempt(`top.location.href = 'https://evil.example/'`),
      attempt(`top.document.title`),
      attempt(`String(window.open('about:blank'))`).replace('InvalidAccessError', 'null'),
      // None of the frames is to be found
      attempt(`String(top.length)`),
    ];
    await new Promise((done) => setTimeout(done, 300));
    return {results, caller};
  });
  expect(tried.results).toEqual(['SecurityError', 'SecurityError', 'null', '0']);
  expect(['TypeError', 'null']).toContain(tried.caller);
  expect(shell.url()).toBe(home);
  expect(page.context().pages()).toHaveLength(1);
  await expect(shell.locator('iframe')).toHaveCount(2);
  // Another app: the camera of this one is gone, and that one has none
  await editor.openText(app(...pair));
  await expect(shell.locator('iframe')).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).meemooRoom)).toBeUndefined();
  editor.errors = editor.errors.filter((error) => !/navigate|popup|sandbox/i.test(error));
});

test('an app that hides from its camera gets none, and no window [trust]', async ({editor}) => {
  const {page} = editor;
  await drawnCamera(page);
  page.on('dialog', (dialog) => dialog.accept());
  await editor.load(app(cam));
  await page.evaluate(() => void (window.name = 'elsewhere'));
  await page.locator('#start button').click();
  await expect(page.locator('mm-video-camera')).toContainText('denied');
  await expect.poll(() => page.context().pages().length).toBe(1);
});
