// One take: a browser with a camera, a mouse pointer you can see, and a recording.
import {spawn} from 'node:child_process';
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {chromium, type Browser, type CDPSession, type Locator, type Page} from '@playwright/test';
import {Editor} from '../tests/editor/editor.ts';

export const here = new URL('./', import.meta.url).pathname;
export const base = process.env.BASE ?? 'http://localhost:8012/';
export const [W, H, FPS] = [1920, 1080, 30];

export const ffmpeg = (...args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const run = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {cwd: here, stdio: 'inherit'});
    run.on('exit', (code) => (code ? reject(new Error(`ffmpeg ${args.join(' ')}`)) : resolve()));
  });

type Spot = Locator | {x: number; y: number};
interface Options {
  /** Example or address after the #; or a whole url */
  at?: string;
  theme?: string;
  width?: number;
  height?: number;
  /** Music goes by this many times slower, for pictures that take long to draw */
  slow?: number;
}

/** Runs in every frame before anything else. Kept as text, so nothing is added to it. */
const inPage = `
  // The pointer: headless browsers draw none
  if (window === top) {
    window.pointer = (x, y, down) => {
      let el = document.getElementById('tour-pointer');
      if (!el) {
        el = document.createElement('div');
        el.id = 'tour-pointer';
        el.innerHTML = '<svg width="30" height="36" viewBox="0 0 20 24"><path d="M2 1v18l4.6-4.2 3 7 3.2-1.4-3-6.8H16z" fill="#111" stroke="#fff" stroke-width="1.6"/></svg>';
        el.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform-origin:2px 1px;filter:drop-shadow(0 2px 2px #0006)';
        document.documentElement.append(el);
      }
      el.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + (down ? 0.8 : 1) + ')';
    };
  }
  // The camera's name would be the path of a file here
  Object.defineProperty(MediaDeviceInfo.prototype, 'label', {get: () => 'webcam'});
  // The sound: what goes to the speakers also goes into a recorder
  const connect = AudioNode.prototype.connect;
  const taps = new Map();
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) {
      if (!taps.has(this.context)) taps.set(this.context, this.context.createMediaStreamDestination());
      connect.call(this, taps.get(this.context));
      window.tap = taps.get(this.context).stream;
    }
    return connect.call(this, to, ...rest);
  };
  if (window.slow) {
    const {get} = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    Object.defineProperty(AudioContext.prototype, 'currentTime', {get() { return get.call(this) / window.slow; }});
  }
  window.listen = () => {
    const chunks = [];
    const recorder = new MediaRecorder(window.tap);
    recorder.ondataavailable = ({data}) => chunks.push(data);
    recorder.start();
    const since = Date.now() / 1000;
    window.heard = () => new Promise((resolve) => {
      recorder.onstop = () => {
        const reader = new FileReader();
        reader.onload = () => resolve({since, data: reader.result.split(',')[1]});
        reader.readAsDataURL(new Blob(chunks));
      };
      recorder.stop();
    });
  };
`;

export class Stage {
  readonly editor: Editor;
  readonly page: Page;
  readonly shell: Page;
  private at = {x: 960, y: 1000};
  private frames: {time: number; file: string}[] = [];
  private busy: Promise<unknown>[] = [];
  private cdp!: CDPSession;
  /** When the take began, in seconds. */
  started = 0;
  private browser: Browser;
  private name: string;

  private constructor(browser: Browser, page: Page, name: string) {
    this.browser = browser;
    this.name = name;
    this.editor = new Editor(page);
    this.page = this.editor.page;
    this.shell = page;
  }

  static async open(
    name: string,
    {at = '#new', theme = 'meemoo-2012', width = 1600, height = 900, slow = 0}: Options = {}
  ) {
    const browser = await chromium.launch({
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-video-capture=${here}out/camera.mjpeg`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    const context = await browser.newContext({
      viewport: {width, height},
      deviceScaleFactor: Math.min(W / width, H / height),
      baseURL: base,
      permissions: ['camera'],
      acceptDownloads: true,
    });
    await context.addInitScript(`window.slow = ${slow};${inPage}`);
    await context.addInitScript((id) => {
      if (window === top && location.protocol !== 'file:') localStorage.setItem('meemoo.theme', id);
    }, theme);
    const stage = new Stage(browser, await context.newPage(), name);
    stage.at = {x: width / 2, y: height - 60};
    stage.shell.on('dialog', (dialog) => dialog.accept());
    await stage.shell.goto(at.startsWith('#') ? base + at : at);
    await stage.wait(1800);
    return stage;
  }

  wait = (ms: number) => this.shell.waitForTimeout(ms);
  close = () => this.browser.close();

  /** Starts the camera of the app; the question for it is answered with yes. */
  async startCamera(button = this.page.getByRole('button', {name: 'start camera'}).first()) {
    await button.click();
    await this.wait(2500);
  }

  private async spot(target: Spot) {
    if ('x' in target) return target;
    await target.waitFor({state: 'visible', timeout: 8000});
    const box = (await target.boundingBox())!;
    return {x: box.x + box.width / 2, y: box.y + box.height / 2};
  }
  private point = (down = false) =>
    this.shell.evaluate(({x, y, down}) => (window as any).pointer(x, y, down), {...this.at, down});

  /** Glides there as a hand would: slow, fast, slow. */
  async move(target: Spot, ms = 600, down = false) {
    const from = this.at;
    const to = await this.spot(target);
    const start = Date.now();
    for (let t = 0; t < 1;) {
      t = Math.min(1, (Date.now() - start) / ms);
      const eased = t * t * (3 - 2 * t);
      this.at = {x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased};
      await Promise.all([this.shell.mouse.move(this.at.x, this.at.y), this.point(down)]);
      await this.wait(8);
    }
  }
  async click(target: Spot, ms = 600) {
    await this.move(target, ms);
    await this.point(true);
    await this.shell.mouse.down();
    await this.wait(90);
    await this.shell.mouse.up();
    await this.point();
  }
  async drag(from: Spot, to: Spot, ms = 900) {
    await this.move(from);
    await this.shell.mouse.down();
    await this.move(to, ms, true);
    await this.wait(80);
    await this.shell.mouse.up();
    await this.point();
  }

  /** Fills the picture with this, or shows all again without a target. */
  async zoom(target?: Locator, ms = 900) {
    let transform = 'none';
    if (target) {
      const box = (await target.boundingBox())!;
      const {width, height} = this.shell.viewportSize()!;
      const scale = Math.max(width / box.width, height / box.height);
      const x = width / 2 - (box.x + box.width / 2) * scale;
      const y = height / 2 - (box.y + box.height / 2) * scale;
      transform = `translate(${x}px, ${y}px) scale(${scale})`;
    }
    await this.shell.evaluate(
      ({transform, ms}) => {
        const root = document.getElementById('app')?.shadowRoot;
        for (const el of root ? [...root.querySelectorAll('iframe')] : [document.body]) {
          el.style.transition = `transform ${ms}ms cubic-bezier(.6, 0, .2, 1)`;
          el.style.transformOrigin = '0 0';
          el.style.transform = transform;
        }
      },
      {transform, ms}
    );
    if (ms) await this.wait(ms + 60);
  }

  async record({sound = false} = {}) {
    const folder = `${here}out/frames/${this.name}`;
    await rm(folder, {recursive: true, force: true});
    await mkdir(folder, {recursive: true});
    await this.point();
    if (sound) await this.page.evaluate(() => (window as any).listen());
    this.cdp = await this.shell.context().newCDPSession(this.shell);
    this.cdp.on('Page.screencastFrame', ({data, metadata, sessionId}) => {
      const file = `${folder}/${this.frames.length}.jpg`;
      this.frames.push({time: metadata.timestamp!, file});
      this.busy.push(writeFile(file, Buffer.from(data, 'base64')));
      this.cdp.send('Page.screencastFrameAck', {sessionId}).catch(() => {});
    });
    this.started = Date.now() / 1000;
    await this.cdp.send('Page.startScreencast', {format: 'jpeg', quality: 95, maxWidth: W, maxHeight: H});
  }

  /** Ends the take: out/takes/<name>.mp4, with sound if it was recorded. */
  async cut({sound = false, close = true} = {}) {
    const end = Date.now() / 1000;
    await this.cdp.send('Page.stopScreencast');
    await Promise.all(this.busy);
    const heard = sound ? await this.page.evaluate(() => (window as any).heard()) : null;
    // A frame stands until the next one; a still page sends none
    const list = this.frames.flatMap(({time, file}, i) => {
      const from = i ? time : Math.min(time, this.started);
      return [
        `file '${file}'`,
        `duration ${Math.max(0.001, (this.frames[i + 1]?.time ?? end) - from).toFixed(4)}`,
      ];
    });
    const input = `${here}out/frames/${this.name}/list.txt`;
    await writeFile(input, `${list.join('\n')}\nfile '${this.frames.at(-1)!.file}'\n`);
    const wav = `${here}out/frames/${this.name}/sound.webm`;
    if (heard) await writeFile(wav, Buffer.from(heard.data, 'base64'));
    const offset = heard ? String(heard.since - Math.min(this.started, this.frames[0].time)) : '0';
    await mkdir(`${here}out/takes`, {recursive: true});
    await ffmpeg(
      ...['-f', 'concat', '-safe', '0', '-i', input],
      ...(heard ? ['-itsoffset', offset, '-i', wav] : []),
      ...[
        '-vf',
        `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:-1:-1:color=0x2b3a42,setsar=1,format=yuv420p`,
      ],
      ...['-c:v', 'libx264', '-crf', '14', '-preset', 'fast'],
      ...(heard ? ['-c:a', 'aac', '-b:a', '192k'] : []),
      `out/takes/${this.name}.mp4`
    );
    console.log(`  ${this.name}: ${(end - this.started).toFixed(1)} s, ${this.frames.length} frames`);
    await rm(`${here}out/frames/${this.name}`, {recursive: true});
    if (close) await this.close();
  }
}
