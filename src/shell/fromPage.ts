// A saved page whose screw was turned opens this window, and hands over its app.
// Any page can do that, so it gets nothing to know, and what it hands over is
// a stranger's app like any other: text, for the frame.
const longest = 50e6;

// Otherwise whoever opened this window has no business here
let page = window.opener as Window | null;
window.opener = null;

/** The app of the page that opened this window; null if there is none, or it doesn't answer. */
export function fromPage(wait = 5000): Promise<string | null> {
  const from = page;
  // Once
  page = null;
  if (!from) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (text: string | null) => {
      window.removeEventListener('message', hear);
      clearTimeout(timer);
      resolve(text);
    };
    const hear = ({source, data}: MessageEvent) => {
      if (source !== from || typeof data?.meemoo !== 'string' || data.meemoo.length > longest) return;
      done(data.meemoo);
    };
    const timer = setTimeout(() => done(null), wait);
    window.addEventListener('message', hear);
    from.postMessage('meemoo-ready', '*');
  });
}
