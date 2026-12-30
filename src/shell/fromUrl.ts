// The app in any page of the web: /view-source?url=https://…. The page is read as text and
// goes to the frame like every stranger's app; there its first <mm-graph> is what opens.
// A browser only lets us read it if its server allows that to everyone
// (Access-Control-Allow-Origin: *), as GitHub Pages does.
import {openApp, takeTurn} from './apps.ts';
import {say} from './frame.ts';

const longest = 50e6;

async function read(url: URL): Promise<string> {
  // As someone nobody knows: not even a page on our own server gets to see who is logged in
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new Error('it doesn’t answer, or its server doesn’t let other sites read it');
  });
  if (!response.ok) throw new Error(`its server answered ${response.status}`);
  const text = await response.text();
  if (text.length > longest) throw new Error('it is too large');
  // Or it is an app of 2012, which is JSON
  if (!/<mm-graph\b/.test(text) && !text.trimStart().startsWith('{'))
    throw new Error('there is no app in it');
  return text;
}

export async function openUrl(address: string) {
  const isLast = takeTurn();
  try {
    const url = URL.parse(address);
    if (!url || !/^https?:$/.test(url.protocol)) throw new Error('that is not the address of a page');
    const text = await read(url);
    if (!isLast()) return;
    openApp({text, parent: url.href});
    // Anyone can make a link to here, so it says whose app this is
    say(`This app is from ${url.host}`);
  } catch (error) {
    if (!isLast()) return;
    openApp({text: ''});
    say(`Could not open the page: ${(error as Error).message}`);
  }
}
