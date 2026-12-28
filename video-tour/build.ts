// Films the shots and cuts them to the voice. See README.md.
import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {existsSync, readdirSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {prepareCamera} from './camera.ts';
import {base, ffmpeg, FPS, H, here, W} from './stage.ts';

interface Shot {
  name: string;
  seconds: number;
  words: string;
}
const storyboard = await readFile(`${here}storyboard.md`, 'utf8');
const shots: Shot[] = storyboard
  .split(/^## /m)
  .slice(1)
  .map((part) => {
    const [, name, seconds] = /^(\S+) · ([\d.]+) s/.exec(part) ?? [];
    if (!name) throw new Error(`"## ${part.split('\n')[0]}" should be like "## 01-made · 5 s"`);
    const words = [...part.matchAll(/^> ?(.*)$/gm)]
      .map(([, line]) => line)
      .join(' ')
      .trim();
    return {name, seconds: Number(seconds), words};
  });

const args = process.argv.slice(2);
const vertical = args.includes('--vertical');
const wanted = args.filter((arg) => !arg.startsWith('--'));
const unknown = wanted.find((name) => name !== 'all' && !shots.some((shot) => shot.name === name));
if (unknown) throw new Error(`There is no shot ${unknown} in storyboard.md`);
const take = (name: string) => `${here}out/takes/${name}.mp4`;
const toFilm = shots.filter(
  ({name}) => wanted.includes('all') || wanted.includes(name) || !existsSync(take(name))
);

// 1. Film
if (toFilm.length) {
  let server: ChildProcess | undefined;
  const up = () =>
    fetch(base).then(
      () => true,
      () => false
    );
  if (!(await up())) {
    server = spawn('npx', ['vite', '--port', new URL(base).port, '--strictPort'], {
      cwd: `${here}..`,
      env: {...process.env, PORT: new URL(base).port},
      detached: true,
      stdio: 'ignore',
    });
    while (!(await up())) await new Promise((resolve) => setTimeout(resolve, 200));
  }
  try {
    await prepareCamera();
    for (const {name} of toFilm) await (await import(`./shots/${name}.ts`)).default();
  } finally {
    if (server) process.kill(-server.pid!);
  }
}

// 2. Cut every shot to its length
const lengthOf = (file: string) => {
  const {stderr} = spawnSync('ffmpeg', ['-hide_banner', '-i', file], {encoding: 'utf8'});
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr)!;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
};
const hasSound = (file: string) =>
  /Audio:/.test(spawnSync('ffmpeg', ['-hide_banner', '-i', file], {encoding: 'utf8'}).stderr);
/** Before the line starts, and after it. */
const [lead, rest] = [0.25, 0.45];
const silence = 'silenceremove=start_periods=1:start_threshold=-45dB';

await mkdir(`${here}out/cut`, {recursive: true});
const voices = readdirSync(`${here}voice`);
const captions: string[] = [];
let now = 0;
for (const {name, seconds, words} of shots) {
  const voice = voices.find((file) => file.startsWith(`${name}.`));
  const sings = hasSound(take(name));
  let length = seconds;
  if (voice) {
    const wav = `out/cut/${name}.wav`;
    const clean = `${silence},areverse,${silence},areverse,loudnorm=I=-16:TP=-1.5`;
    await ffmpeg('-i', `voice/${voice}`, '-af', clean, '-ar', '48000', '-ac', '2', wav);
    length = lengthOf(here + wav) + lead + rest;
    // What it sings is heard, too
    if (sings) length = Math.max(length, seconds);
  }
  length = Math.round(length * FPS) / FPS;
  // A little faster or slower fits it; beyond that the end is cut off, or stands still
  const speed = sings ? 1 : Math.min(1.35, Math.max(0.8, lengthOf(take(name)) / length));
  const sound = [
    ...(sings
      ? [`[0:a]atrim=0:${length},volume=${voice ? 0.35 : 0.9},afade=t=out:st=${length - 0.4}:d=0.4[own]`]
      : []),
    ...(voice ? [`[1:a]adelay=${lead * 1000}:all=1[voice]`] : []),
    `anullsrc=r=48000:cl=stereo,atrim=0:${length}[still]`,
  ];
  const tracks = ['[still]', ...(sings ? ['[own]'] : []), ...(voice ? ['[voice]'] : [])];
  await ffmpeg(
    ...['-i', `out/takes/${name}.mp4`],
    ...(voice ? ['-i', `out/cut/${name}.wav`] : []),
    '-filter_complex',
    [
      `[0:v]setpts=PTS/${speed},tpad=stop_mode=clone:stop_duration=60,fps=${FPS},trim=0:${length},setpts=PTS-STARTPTS[v]`,
      ...sound,
      `${tracks.join('')}amix=inputs=${tracks.length}:normalize=0:duration=first[a]`,
    ].join(';'),
    ...['-map', '[v]', '-map', '[a]', '-r', String(FPS), '-c:v', 'libx264', '-crf', '15', '-preset', 'fast'],
    ...['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(length), `out/cut/${name}.mp4`]
  );

  // Captions: a sentence or so at a time, each as long as its share of the letters
  const parts = words.match(/[^.!?]+[.!?]*\s*/g) ?? [];
  const spoken = length - (voice ? lead + rest : 0.6);
  let at = now + (voice ? lead : 0.2);
  for (const part of parts) {
    const until = at + (spoken * part.length) / words.length;
    captions.push(
      `Dialogue: 0,${stamp(at)},${stamp(until)},Words,,0,0,0,,${part.trim().replace(/[{}\\]/g, '')}`
    );
    at = until;
  }
  if (!voice) captions.push(`Dialogue: 0,${stamp(now)},${stamp(now + length)},Shot,,0,0,0,,${name}`);
  console.log(
    `${name}: ${length.toFixed(1)} s${voice ? ', your voice' : ''}${speed === 1 ? '' : `, ×${speed.toFixed(2)}`}`
  );
  now += length;
}

function stamp(time: number) {
  const s = (time % 60).toFixed(2).padStart(5, '0');
  return `${Math.floor(time / 3600)}:${String(Math.floor(time / 60) % 60).padStart(2, '0')}:${s}`;
}
/** Shots without a voice show their name in the corner, to talk about them. */
const subtitles = (width: number, height: number, size: number, bottom: number) => `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV
Style: Words,DejaVu Sans,${size},&H00FFFFFF,&H30201810,&H30201810,-1,3,14,0,2,80,80,${bottom}
Style: Shot,DejaVu Sans,24,&H00FFFFFF,&H60000000,&H60000000,0,3,6,0,7,20,20,20

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${captions.join('\n')}
`;

// 3. Join
await writeFile(`${here}out/cut/list.txt`, shots.map(({name}) => `file '${name}.mp4'`).join('\n'));
const join = async (file: string, picture: string) =>
  ffmpeg(
    ...['-f', 'concat', '-safe', '0', '-i', 'out/cut/list.txt', '-vf', picture],
    ...[
      '-c:v',
      'libx264',
      '-crf',
      '19',
      '-preset',
      'slow',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
    ],
    ...['-movflags', '+faststart', file]
  );
await writeFile(`${here}out/cut/wide.ass`, subtitles(W, H, 50, 60));
await join('out/tour.mp4', 'ass=out/cut/wide.ass');
if (vertical) {
  await writeFile(`${here}out/cut/tall.ass`, subtitles(1080, 1920, 66, 330));
  await join(
    'out/tour-vertical.mp4',
    'scale=1080:-2,pad=1080:1920:0:560:color=0x14232c,ass=out/cut/tall.ass'
  );
}
console.log(`out/tour.mp4: ${now.toFixed(1)} s`);
