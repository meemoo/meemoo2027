// The frame an app runs in. Every app gets a new one, so that nothing of the app
// before is left in it.
import {signal} from '@preact/signals';
import {ready, type Ask, type Media, type Start, type Tell} from '../bridge.ts';
import {runOriginOf} from '../origins.ts';
import {readPrefs} from './prefs.ts';

const runOrigin = runOriginOf(location.origin);

/** What the frame says about its app. */
export const app = signal({title: '', unsaved: false});

// In a shadow root the frame is not among `window.frames`. Otherwise code in one
// Meemoo window could open a second one, and reach the app in there: both run on
// the same origin.
const host = document.getElementById('app')!.attachShadow({mode: 'open'});
let port: Promise<MessagePort>;
let stop = () => {};
let answer: (ask: Ask) => Promise<unknown>;
/** Who answers what the frame asks. */
export const answerWith = (handle: typeof answer) => (answer = handle);

export function start(next: Pick<Start, 'text' | 'parent' | 'unsaved' | 'lid'>, media: Media[] = []) {
  stop();
  const frame = document.createElement('iframe');
  frame.title = 'Meemoo editor';
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
  const rights = 'allow-scripts allow-downloads allow-forms allow-popups allow-popups-to-escape-sandbox';
  frame.setAttribute('sandbox', runOrigin ? `${rights} allow-same-origin` : rights);
  frame.allow = ['fullscreen', 'clipboard-write', 'autoplay', 'accelerometer', 'gyroscope', ...media].join(
    '; '
  );
  frame.src = new URL('run.html', runOrigin ? runOrigin + location.pathname : location.href).href;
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
        const message: Tell = {start: {...next, media, prefs: readPrefs()}};
        frame.contentWindow!.postMessage(message, runOrigin ?? '*', [channel.port2]);
        frame.focus();
        resolve(channel.port1);
      },
      {signal: aborter.signal}
    );
  });
  host.replaceChildren(frame);
}

export const tell = async (message: Tell) => (await port).postMessage(message);
export const say = (text: string) => tell({say: text});
export const focusApp = () => host.querySelector('iframe')?.focus();
export const canUseMedia = Boolean(runOrigin);
