// The app of 2012 itself, from the first commit of this repository; then the same app now.
import {execSync} from 'node:child_process';
import {createReadStream, existsSync, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, normalize} from 'node:path';
import {Stage, ffmpeg, here} from '../stage.ts';

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

export default async () => {
  const folder = `${here}out/2012`;
  if (!existsSync(folder)) {
    mkdirSync(folder, {recursive: true});
    execSync(`git archive $(git rev-list --max-parents=0 HEAD) | tar x -C ${folder}`, {cwd: here + '..'});
  }
  const server = createServer(({url}, response) => {
    const path = normalize(decodeURIComponent(new URL(url!, 'http://x').pathname));
    const file = join(folder, path === '/' ? 'index.html' : path);
    if (!existsSync(file)) return void response.writeHead(404).end();
    response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(8013, '127.0.0.1', resolve));

  const old = await Stage.open('04a', {
    at: 'http://localhost:8013/#example/camdoodle',
    width: 1600,
    height: 900,
  });
  await old.wait(2500);
  // Its editor is a page, not a frame
  await old.shell.getByRole('button', {name: 'start camera'}).first().click();
  await old.wait(1500);
  await old.shell.getByText('Send image').first().click();
  await old.record();
  await old.move({x: 1000, y: 420}, 1200);
  await old.wait(2600);
  await old.cut();
  server.close();

  const now = await Stage.open('04b', {at: '#example/camdoodle'});
  await now.startCamera();
  await now.page.getByText('Send image').first().click();
  await now.wait(500);
  await now.page.keyboard.press('f');
  await now.wait(600);
  await now.record();
  await now.move({x: 1000, y: 420}, 1200);
  await now.wait(2600);
  await now.cut();
  await ffmpeg(
    '-i',
    'out/takes/04a.mp4',
    '-i',
    'out/takes/04b.mp4',
    '-filter_complex',
    'xfade=duration=0.3:offset=3.4',
    '-crf',
    '14',
    'out/takes/04-years.mp4'
  );
};
