// The frame an app runs in. Every app gets a new one, so that nothing of the app
// before is left in it.
import {signal} from '@preact/signals';
import {ready, type Ask, type Media, type Meeting, type Start, type Tell} from '../bridge.ts';
import {runOriginOf} from '../origins.ts';
import {fileOf} from './address.ts';
import {readPrefs} from './prefs.ts';

const runOrigin = runOriginOf(location.origin);

/** What the frame says about its app. */
export const app = signal({title: '', unsaved: false});

// In a shadow root the frame is not among `window.frames`. Otherwise code in one
// Meemoo window could open a second one, and reach the app in there: both run on
// the same origin.
const host = document.getElementById('app')!.attachShadow({mode: 'open'});
let connect: (port: Promise<MessagePort>) => void;
/** To the frame there is; what is said before the first one waits for it. */
let port = new Promise<MessagePort>((resolve) => (connect = resolve));
let stop = () => {};
let answer: (ask: Ask) => Promise<unknown>;
/** Who answers what the frame asks. */
export const answerWith = (handle: typeof answer) => (answer = handle);

/** The frame with the app. Its name is a secret: who knows that can find it. */
let frame: HTMLIFrameElement;
const secret = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
const pageOf = (name: string) => {
  const {origin, pathname} = fileOf(name);
  return (runOrigin ?? origin) + pathname;
};

export function start(next: Omit<Start, 'prefs'>) {
  stop();
  frame = document.createElement('iframe');
  frame.name = secret();
  frame.title = 'Meemoo editor';
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
  const rights = 'allow-scripts allow-downloads allow-forms allow-popups allow-popups-to-escape-sandbox';
  frame.setAttribute('sandbox', runOrigin ? `${rights} allow-same-origin` : rights);
  // Not the camera: after a yes that is in a frame beside this one, see admit()
  frame.allow = 'fullscreen; clipboard-write; autoplay; accelerometer; gyroscope';
  frame.src = pageOf('run.html');
  app.value = {title: '', unsaved: Boolean(next.unsaved)};

  const aborter = new AbortController();
  const channel = new MessageChannel();
  stop = () => {
    aborter.abort();
    channel.port1.close();
  };
  port = new Promise((resolve) => {
    window.addEventListener(
      'message',
      (event) => {
        if (event.source !== frame.contentWindow || event.data !== ready) return;
        if (event.origin !== (runOrigin ?? 'null')) return;
        // Once: whatever the frame may load later gets nothing
        aborter.abort();
        channel.port1.onmessage = async ({data}: MessageEvent<Ask>) => {
          const value = await answer(data);
          channel.port1.postMessage({answer: data?.id, value} satisfies Tell);
        };
        const message: Tell = {start: {...next, prefs: readPrefs()}};
        frame.contentWindow!.postMessage(message, runOrigin ?? '*', [channel.port2]);
        frame.focus();
        resolve(channel.port1);
      },
      {signal: aborter.signal}
    );
  });
  connect(port);
  // With the app before, its camera goes
  host.replaceChildren(frame);
}

/** A frame that nobody sees, beside the one with the app. */
const addFrame = (allow: string, sandbox?: string) =>
  new Promise<HTMLIFrameElement>((loaded) => {
    const extra = document.createElement('iframe');
    extra.name = secret();
    extra.allow = allow;
    if (sandbox) extra.setAttribute('sandbox', sandbox);
    extra.ariaHidden = 'true';
    extra.tabIndex = -1;
    // Not `display: none`: what is in there has to count as awake
    extra.style.cssText = 'position:fixed;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    extra.onload = () => loaded(extra);
    extra.src = pageOf('door.html');
    host.append(extra);
  });

/** Gives the app a frame beside its own that may use these, so that it runs on. src/door.ts says how. */
export async function admit(media: Media[]): Promise<boolean> {
  const current = frame;
  const [room, door] = await Promise.all([
    addFrame(media.join('; '), 'allow-scripts allow-same-origin'),
    addFrame(''),
  ]);
  // Another app was opened meanwhile
  if (current !== frame) return false;
  const {port1, port2} = new MessageChannel();
  const hasMet = await new Promise<boolean>((met) => {
    port1.onmessage = ({data}) => met(data === true);
    const names: Meeting = {app: frame.name, room: room.name};
    door.contentWindow!.postMessage(names, runOrigin!, [port2]);
  });
  door.remove();
  return hasMet;
}

export const tell = async (message: Tell) => (await port).postMessage(message);
/** What was said last. */
export let said = '';
export const say = (text: string) => tell({say: (said = text)});
export const focusApp = () => frame?.focus();
export const canUseMedia = Boolean(runOrigin);
